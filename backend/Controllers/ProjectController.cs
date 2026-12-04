using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Nexora.Api.Data;
using Nexora.Api.Dtos.Requests;
using Nexora.Api.Dtos.Responses;
using Nexora.Api.Enums;
using Nexora.Api.Helpers;
using Nexora.Api.Interfaces;
using Nexora.Api.Models;
using Nexora.Api.Services;

namespace Nexora.Api.Controllers;

[Route("api/projects")]
[ApiController]
public class ProjectController : ControllerBase
{
    private readonly IProjectService _projectService;
    private readonly IProjectRepository _projectRepository;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly BadgeService _badgeService;
    private readonly IAiReviewService _aiReviewService;
    private readonly IStorageService _storageService;
    private readonly IPdfWatermarkService _watermarkService;
    private readonly AppDbContext _dbContext;

    public ProjectController(
        IProjectService projectService,
        IProjectRepository projectRepository,
        UserManager<ApplicationUser> userManager,
        BadgeService badgeService,
        IAiReviewService aiReviewService,
        IStorageService storageService,
        IPdfWatermarkService watermarkService,
        AppDbContext dbContext)
    {
        _projectService = projectService;
        _projectRepository = projectRepository;
        _userManager = userManager;
        _badgeService = badgeService;
        _aiReviewService = aiReviewService;
        _storageService = storageService;
        _watermarkService = watermarkService;
        _dbContext = dbContext;
    }

    [HttpPost("extract-from-pdf")]
    [Authorize]
    [RequestSizeLimit(20 * 1024 * 1024)]
    public async Task<IActionResult> ExtractFromPdf(IFormFile file)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId))
            return Unauthorized();

        var user = await _userManager.FindByIdAsync(userId);
        if (!FeatureAccessHelper.HasAiAccess(user))
            return StatusCode(403, new { message = "Recurso exclusivo para contas habilitadas." });

        if (file == null || file.Length == 0)
            return BadRequest(new { message = "Envie um arquivo PDF válido." });

        if (!file.FileName.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(file.ContentType, "application/pdf", StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new { message = "Apenas arquivos PDF são suportados para extração automática." });
        }

        await using var ms = new MemoryStream();
        await file.CopyToAsync(ms);

        try
        {
            var extracted = await _aiReviewService.ExtractFromPdfAsync(ms.ToArray(), file.FileName);
            return Ok(extracted);
        }
        catch (Exception ex)
        {
            return StatusCode(502, new { message = $"Não foi possível extrair os dados do PDF com a IA: {ex.Message}" });
        }
    }

    [HttpPost]
    [Authorize]
    public async Task<IActionResult> Create([FromBody] CreateProjectRequestDto request)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId))
            return Unauthorized();

        if (string.IsNullOrWhiteSpace(request.FileUrl))
            return BadRequest(new { message = "Envie o arquivo PDF principal do projeto." });

        var validationErrors = ProjectSubmissionValidator.Validate(request.ContentBlocks, request.SelectedTags);
        if (validationErrors.Count > 0)
            return BadRequest(new { message = validationErrors.First(), errors = validationErrors });

        var user = await _userManager.FindByIdAsync(userId);
        if (user?.RoleType == UserRole.Professor)
            return StatusCode(403, new { message = "professores não podem publicar projetos." });

        var result = await _projectService.CreateProjectAsync(request, userId);
        return Ok(result);
    }

    [HttpGet("tags")]
    [AllowAnonymous]
    public IActionResult GetTagCatalog() => Ok(ProjectTagCatalog.GetOptions());

    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> GetFeed(
        [FromQuery] string? search, [FromQuery] ProjectCategory? category,
        [FromQuery] ThematicArea? thematicArea, [FromQuery] double? minGrade,
        [FromQuery] string? sort, [FromQuery] int page = 1, [FromQuery] int pageSize = 10)
    {
        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 10;
        if (pageSize > 50) pageSize = 50;

        var feed = await _projectService.GetFeedAsync(search, category, thematicArea, minGrade, sort, page, pageSize);
        return Ok(feed);
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<IActionResult> GetMyProjects([FromQuery] ProjectCategory? type, [FromQuery] int page = 1, [FromQuery] int pageSize = 10)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 10;
        if (pageSize > 50) pageSize = 50;

        var result = await _projectService.GetMyProjectsAsync(userId, type, page, pageSize, viewerUserId: userId);
        return Ok(result);
    }

    [HttpGet("me/collaborations")]
    [Authorize]
    public async Task<IActionResult> GetMyCollaborations([FromQuery] int page = 1, [FromQuery] int pageSize = 10)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 10;
        if (pageSize > 50) pageSize = 50;

        var result = await _projectService.GetCollaboratedProjectsAsync(userId, page, pageSize);
        return Ok(result);
    }

    [HttpGet("user/{userId}")]
    [AllowAnonymous]
    public async Task<IActionResult> GetByUser(string userId, [FromQuery] int page = 1, [FromQuery] int pageSize = 10)
    {
        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 10;
        if (pageSize > 50) pageSize = 50;

        var currentUserId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var viewerId = string.Equals(currentUserId, userId, StringComparison.Ordinal) ? currentUserId : null;
        var result = await _projectService.GetMyProjectsAsync(userId, null, page, pageSize, viewerUserId: viewerId);
        return Ok(result);
    }

    [HttpGet("user/{userId}/collaborations")]
    [AllowAnonymous]
    public async Task<IActionResult> GetCollaborationsByUser(string userId, [FromQuery] int page = 1, [FromQuery] int pageSize = 10)
    {
        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 10;
        if (pageSize > 50) pageSize = 50;

        var result = await _projectService.GetCollaboratedProjectsAsync(userId, page, pageSize);
        return Ok(result);
    }

    [HttpGet("{id:guid}")]
    [AllowAnonymous]
    public async Task<IActionResult> GetById(Guid id)
    {
        var internalId = await _projectRepository.ResolveIdByPublicIdAsync(id);
        if (!internalId.HasValue)
            return NotFound(new { message = "Projeto não encontrado." });

        var currentUserId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var isProfessor = false;
        if (!string.IsNullOrEmpty(currentUserId))
        {
            var currentUser = await _userManager.FindByIdAsync(currentUserId);
            isProfessor = currentUser?.RoleType == UserRole.Professor;
        }

        var result = await _projectService.GetByIdAsync(internalId.Value, currentUserId, isProfessor);

        if (!result.Succeeded)
            return result.IsNotFound ? NotFound(new { result.Message }) : BadRequest(new { result.Message });

        if (result.Data?.IsPrivate == true)
        {
            var isAllowed = !string.IsNullOrEmpty(currentUserId) && (
                result.Data.AuthorId == currentUserId ||
                result.Data.Collaborators.Any(c => c.Id == currentUserId)
            );
            if (!isAllowed)
                return NotFound(new { message = "Projeto não encontrado." });
        }

        return Ok(result.Data);
    }

    [HttpPut("{id:guid}")]
    [Authorize]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateProjectRequestDto request)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        var internalId = await _projectRepository.ResolveIdByPublicIdAsync(id);
        if (!internalId.HasValue)
            return NotFound(new { message = "Projeto não encontrado." });

        var validationErrors = ProjectSubmissionValidator.Validate(request.ContentBlocks, request.SelectedTags);
        if (validationErrors.Count > 0)
            return BadRequest(new { message = validationErrors.First(), errors = validationErrors });

        var result = await _projectService.UpdateAsync(internalId.Value, request, userId);

        if (!result.Succeeded)
        {
            if (result.IsNotFound) return NotFound(new { result.Message });
            if (result.IsForbidden) return Forbid();
            return BadRequest(new { result.Message });
        }

        return Ok(result.Data);
    }

    [HttpDelete("{id:guid}")]
    [Authorize]
    public async Task<IActionResult> Delete(Guid id)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        var internalId = await _projectRepository.ResolveIdByPublicIdAsync(id);
        if (!internalId.HasValue)
            return NotFound(new { message = "Projeto não encontrado." });

        var result = await _projectService.DeleteAsync(internalId.Value, userId);

        if (!result.Succeeded)
        {
            if (result.IsNotFound) return NotFound(new { result.Message });
            if (result.IsForbidden) return Forbid();
            return BadRequest(new { result.Message });
        }

        return Ok(new { result.Message });
    }

    [HttpPost("{id:guid}/views")]
    [AllowAnonymous]
    public async Task<IActionResult> IncrementView(Guid id)
    {
        var internalId = await _projectRepository.ResolveIdByPublicIdAsync(id);
        if (!internalId.HasValue)
            return NotFound(new { message = "Projeto não encontrado." });

        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var result = await _projectService.IncrementViewAsync(internalId.Value, userId);

        if (!result.Succeeded)
            return result.IsNotFound ? NotFound(new { result.Message }) : BadRequest(new { result.Message });

        return Ok(new { result.Message });
    }

    [HttpGet("{id:guid}/download")]
    [Authorize]
    [EnableRateLimiting("project-download")]
    public async Task<IActionResult> Download(Guid id, [FromQuery] string mode = "download", CancellationToken ct = default)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId))
            return Unauthorized();

        var internalId = await _projectRepository.ResolveIdByPublicIdAsync(id);
        if (!internalId.HasValue)
            return NotFound(new { message = "Projeto não encontrado." });

        var project = await _projectRepository.GetByIdAsync(internalId.Value);
        if (project is null || !CanAccessProject(project, userId))
            return NotFound(new { message = "Projeto não encontrado." });

        if (string.IsNullOrWhiteSpace(project.FileUrl))
            return BadRequest(new { message = "Este projeto não possui arquivo PDF para download." });

        return await StreamWatermarkedPdfAsync(
            project,
            project.FileUrl,
            project.OriginalFileName ?? project.Title,
            userId,
            mode,
            isPrimaryFile: true,
            ct);
    }

    [HttpPost("{id:guid}/downloads/{verificationCode}/record-download")]
    [Authorize]
    public async Task<IActionResult> RecordDownload(Guid id, string verificationCode, CancellationToken ct = default)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId))
            return Unauthorized();

        var internalId = await _projectRepository.ResolveIdByPublicIdAsync(id);
        if (!internalId.HasValue)
            return NotFound(new { message = "Projeto não encontrado." });

        var project = await _projectRepository.GetByIdAsync(internalId.Value);
        if (project is null || !CanAccessProject(project, userId))
            return NotFound(new { message = "Projeto não encontrado." });

        var normalizedCode = verificationCode.Trim().ToUpperInvariant();
        var log = await _dbContext.ProjectDownloadLogs.FirstOrDefaultAsync(l =>
            l.ProjectId == internalId.Value &&
            l.VerificationCode == normalizedCode &&
            l.DownloaderUserId == userId, ct);

        if (log is null)
            return NotFound(new { message = "Registro de leitura não encontrado." });

        if (string.Equals(log.Action, "View", StringComparison.OrdinalIgnoreCase))
        {
            log.Action = "Download";
            if (!string.Equals(project.UserId, userId, StringComparison.Ordinal))
                project.DownloadCount++;

            await _dbContext.SaveChangesAsync(ct);
        }

        return Ok(new { downloadCount = project.DownloadCount, action = log.Action });
    }

    [HttpGet("{id:guid}/blocks/{blockId:int}/download")]
    [Authorize]
    [EnableRateLimiting("project-download")]
    public async Task<IActionResult> DownloadContentBlock(Guid id, int blockId, CancellationToken ct = default)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId))
            return Unauthorized();

        var internalId = await _projectRepository.ResolveIdByPublicIdAsync(id);
        if (!internalId.HasValue)
            return NotFound(new { message = "Projeto não encontrado." });

        var project = await _projectRepository.GetByIdAsync(internalId.Value);
        if (project is null || !CanAccessProject(project, userId))
            return NotFound(new { message = "Projeto não encontrado." });

        var block = project.ContentBlocks.FirstOrDefault(b =>
            b.Id == blockId && b.Type == ProjectContentBlockType.Document);
        if (block is null || string.IsNullOrWhiteSpace(block.Url))
            return NotFound(new { message = "Documento não encontrado." });

        return await StreamWatermarkedPdfAsync(
            project,
            block.Url,
            block.Caption ?? project.Title,
            userId,
            mode: "download",
            isPrimaryFile: false,
            ct);
    }

    [HttpGet("{id:guid}/downloads")]
    [Authorize]
    public async Task<IActionResult> GetDownloadLogs(Guid id, CancellationToken ct = default)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId))
            return Unauthorized();

        var internalId = await _projectRepository.ResolveIdByPublicIdAsync(id);
        if (!internalId.HasValue)
            return NotFound(new { message = "Projeto não encontrado." });

        var project = await _projectRepository.GetByIdAsync(internalId.Value);
        if (project is null)
            return NotFound(new { message = "Projeto não encontrado." });

        var user = await _userManager.FindByIdAsync(userId);
        var isAuthor = string.Equals(project.UserId, userId, StringComparison.Ordinal);
        var isCollaborator = project.Collaborators.Any(c => string.Equals(c.UserId, userId, StringComparison.Ordinal));
        var isProfessor = user?.RoleType == UserRole.Professor;

        if (!isAuthor && !isCollaborator && (!isProfessor || project.IsPrivate))
            return Forbid();

        var logs = await _dbContext.ProjectDownloadLogs
            .AsNoTracking()
            .Include(l => l.DownloaderUser)
            .Where(l => l.ProjectId == internalId.Value)
            .OrderByDescending(l => l.DownloadedAt)
            .Take(100)
            .Select(l => new ProjectDownloadLogDto
            {
                VerificationCode = l.VerificationCode,
                DownloaderName = l.DownloaderUser != null ? l.DownloaderUser.Name : "Usuário",
                DownloaderRole = l.DownloaderUser != null ? l.DownloaderUser.RoleType.ToString() : string.Empty,
                DownloaderCourse = l.DownloaderUser != null ? l.DownloaderUser.Course : null,
                Action = l.Action,
                DownloadedAt = l.DownloadedAt
            })
            .ToListAsync(ct);

        return Ok(logs);
    }

    [HttpPost("{id:guid}/ai-review")]
    [Authorize]
    [EnableRateLimiting("portfolio-ai")]
    public async Task<IActionResult> AiReview(Guid id)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId))
            return Unauthorized();

        var user = await _userManager.FindByIdAsync(userId);
        if (!FeatureAccessHelper.HasAiAccess(user))
            return StatusCode(403, new { message = "Recurso exclusivo para contas habilitadas." });

        var internalId = await _projectRepository.ResolveIdByPublicIdAsync(id);
        if (!internalId.HasValue)
            return NotFound(new { message = "Projeto não encontrado." });

        var project = await _projectRepository.GetByIdAsync(internalId.Value);
        if (project is null || !CanAccessProject(project, userId))
            return NotFound(new { message = "Projeto não encontrado." });

        var result = await _projectService.GenerateAiReviewAsync(internalId.Value);

        if (!result.Succeeded)
            return result.IsNotFound ? NotFound(new { result.Message }) : BadRequest(new { result.Message });

        return Ok(result.Data);
    }

    [HttpPost("{id:guid}/badges/{badge}")]
    [Authorize]
    public async Task<IActionResult> AwardBadge(Guid id, BadgeType badge)
    {
        var internalId = await _projectRepository.ResolveIdByPublicIdAsync(id);
        if (!internalId.HasValue)
            return NotFound(new { message = "Projeto não encontrado." });

        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var user = await _userManager.FindByIdAsync(userId!);
        if (user == null || user.RoleType != UserRole.Professor)
            return Forbid();

        var result = await _badgeService.AwardBadgeAsync(internalId.Value, userId!, badge);
        if (!result.Succeeded)
            return result.IsNotFound ? NotFound(new { result.Message }) : Conflict(new { result.Message });

        return Ok(new { result.Message });
    }

    [HttpDelete("{id:guid}/badges/{badge}")]
    [Authorize]
    public async Task<IActionResult> RemoveBadge(Guid id, BadgeType badge)
    {
        var internalId = await _projectRepository.ResolveIdByPublicIdAsync(id);
        if (!internalId.HasValue)
            return NotFound(new { message = "Projeto não encontrado." });

        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var user = await _userManager.FindByIdAsync(userId!);
        if (user == null || user.RoleType != UserRole.Professor)
            return Forbid();

        var result = await _badgeService.RemoveBadgeAsync(internalId.Value, userId!, badge);
        if (!result.Succeeded)
            return result.IsNotFound ? NotFound(new { result.Message }) : BadRequest(new { result.Message });

        return Ok(new { result.Message });
    }

    private static bool CanAccessProject(Project project, string? userId) =>
        !project.IsPrivate ||
        (!string.IsNullOrEmpty(userId) && (
            string.Equals(project.UserId, userId, StringComparison.Ordinal) ||
            project.Collaborators.Any(c => string.Equals(c.UserId, userId, StringComparison.Ordinal))));

    private async Task<IActionResult> StreamWatermarkedPdfAsync(
        Project project,
        string fileReference,
        string? preferredFileName,
        string userId,
        string mode,
        bool isPrimaryFile,
        CancellationToken ct)
    {
        var storedFile = await _storageService.FindStoredFileAsync(fileReference, ct);
        if (storedFile is null)
            return NotFound(new { message = "Arquivo PDF não encontrado no armazenamento." });

        var pdfBytes = await _storageService.ReadAllBytesAsync(storedFile, ct);
        if (pdfBytes is null || pdfBytes.Length == 0)
            return NotFound(new { message = "Arquivo PDF indisponível no momento." });

        var originalSha256 = _watermarkService.ComputeSha256Hex(pdfBytes);
        if (string.IsNullOrWhiteSpace(storedFile.Sha256))
            storedFile.Sha256 = originalSha256;

        if (isPrimaryFile)
        {
            if (string.IsNullOrWhiteSpace(project.OriginalFileSha256))
                project.OriginalFileSha256 = originalSha256;
            if (string.IsNullOrWhiteSpace(project.OriginalFileName) && !string.IsNullOrWhiteSpace(storedFile.OriginalFileName))
                project.OriginalFileName = storedFile.OriginalFileName;
        }

        var isViewMode = string.Equals(mode, "view", StringComparison.OrdinalIgnoreCase);
        var action = isViewMode ? "View" : "Download";
        var verificationCode = _watermarkService.GenerateVerificationCode();
        var downloadedAt = DateTime.UtcNow;

        var stamped = _watermarkService.ApplyInvisibleWatermark(
            pdfBytes,
            new WatermarkMetadata(
                project.PublicId,
                project.User?.Name ?? "Autor Ágora",
                verificationCode,
                downloadedAt));

        var remoteIp = HttpContext?.Connection?.RemoteIpAddress?.ToString();
        var ipHash = string.IsNullOrWhiteSpace(remoteIp)
            ? null
            : Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(remoteIp)));

        _dbContext.ProjectDownloadLogs.Add(new ProjectDownloadLog
        {
            VerificationCode = verificationCode,
            ProjectId = project.Id,
            DownloaderUserId = userId,
            Action = action,
            DownloadedAt = downloadedAt,
            WatermarkSignature = stamped.SignatureHex,
            IpAddressHash = ipHash
        });

        if (!isViewMode && !string.Equals(project.UserId, userId, StringComparison.Ordinal))
            project.DownloadCount++;

        await _dbContext.SaveChangesAsync(ct);

        Response.Headers["X-Agora-Verification-Code"] = verificationCode;
        Response.Headers.CacheControl = "private, no-store";

        var baseName = !string.IsNullOrWhiteSpace(preferredFileName)
            ? preferredFileName.Trim()
            : (!string.IsNullOrWhiteSpace(storedFile.OriginalFileName) ? storedFile.OriginalFileName : "documento-agora.pdf");
        var downloadName = baseName.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase) ? baseName : $"{baseName}.pdf";

        return File(stamped.PdfBytes, "application/pdf", downloadName);
    }
}
