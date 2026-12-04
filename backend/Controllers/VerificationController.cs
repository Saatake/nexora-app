using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Nexora.Api.Data;
using Nexora.Api.Dtos.Responses;
using Nexora.Api.Enums;
using Nexora.Api.Interfaces;
using Nexora.Api.Models;

namespace Nexora.Api.Controllers;

[Route("api/verification")]
[ApiController]
public class VerificationController : ControllerBase
{
    private readonly AppDbContext _dbContext;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly IPdfWatermarkService _watermarkService;

    public VerificationController(
        AppDbContext dbContext,
        UserManager<ApplicationUser> userManager,
        IPdfWatermarkService watermarkService)
    {
        _dbContext = dbContext;
        _userManager = userManager;
        _watermarkService = watermarkService;
    }

    [HttpGet("{code}")]
    [AllowAnonymous]
    [EnableRateLimiting("verification")]
    public async Task<IActionResult> VerifyByCode(string code, CancellationToken ct = default)
    {
        var normalizedCode = (code ?? string.Empty).Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(normalizedCode))
            return BadRequest(new { message = "Informe o código de verificação." });

        var log = await _dbContext.ProjectDownloadLogs
            .AsNoTracking()
            .Include(l => l.DownloaderUser)
            .Include(l => l.Project).ThenInclude(p => p!.User)
            .FirstOrDefaultAsync(l => l.VerificationCode == normalizedCode, ct);

        if (log?.Project is null)
        {
            return Ok(new VerificationResponseDto
            {
                Status = "NotFound",
                Message = "Nenhum registro de download encontrado para este código no Ágora.",
                IsAuthentic = false,
                IsTampered = false,
                VerificationCode = normalizedCode
            });
        }

        var canSeeDownloader = await CanViewDownloaderAsync(log.Project.UserId);
        return Ok(BuildTraceResponse(
            log.Project,
            log,
            watermarkSource: null,
            fileSha256: log.Project.OriginalFileSha256,
            verificationCode: log.VerificationCode,
            canSeeDownloader: canSeeDownloader));
    }

    [HttpPost("pdf")]
    [AllowAnonymous]
    [EnableRateLimiting("verification")]
    [RequestSizeLimit(20 * 1024 * 1024)]
    public async Task<IActionResult> VerifyByPdf(IFormFile file, CancellationToken ct = default)
    {
        if (file is null || file.Length == 0)
            return BadRequest(new { message = "Envie um arquivo PDF válido." });

        if (!file.FileName.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(file.ContentType, "application/pdf", StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new { message = "Somente arquivos PDF podem ser verificados." });
        }

        await using var ms = new MemoryStream();
        await file.CopyToAsync(ms, ct);
        var bytes = ms.ToArray();

        var inspection = _watermarkService.InspectPdf(bytes);

        if (inspection.Status == PdfInspectionStatus.InvalidPdf)
        {
            return Ok(new VerificationResponseDto
            {
                Status = "InvalidPdf",
                Message = "Não foi possível ler o arquivo enviado como um PDF válido.",
                IsAuthentic = false,
                IsTampered = false,
                FileSha256 = inspection.FileSha256
            });
        }

        if (inspection.Status == PdfInspectionStatus.Tampered)
        {
            return Ok(new VerificationResponseDto
            {
                Status = "Tampered",
                Message = "A assinatura de autenticidade Ágora contida neste PDF é inválida ou foi adulterada.",
                IsAuthentic = false,
                IsTampered = true,
                WatermarkSource = inspection.WatermarkSource.ToString(),
                FileSha256 = inspection.FileSha256
            });
        }

        if (inspection.Status == PdfInspectionStatus.AuthenticWithTrace)
        {
            ProjectDownloadLog? log = null;
            if (!string.IsNullOrWhiteSpace(inspection.VerificationCode))
            {
                log = await _dbContext.ProjectDownloadLogs
                    .AsNoTracking()
                    .Include(l => l.DownloaderUser)
                    .Include(l => l.Project).ThenInclude(p => p!.User)
                    .FirstOrDefaultAsync(l => l.VerificationCode == inspection.VerificationCode, ct);
            }

            var project = log?.Project;
            if (project is null && inspection.ProjectPublicId.HasValue)
            {
                project = await _dbContext.Projects
                    .AsNoTracking()
                    .Include(p => p.User)
                    .FirstOrDefaultAsync(p => p.PublicId == inspection.ProjectPublicId.Value, ct);
            }

            if (project is null)
            {
                return Ok(new VerificationResponseDto
                {
                    Status = "AuthenticWithTrace",
                    Message = "Este PDF possui assinatura criptográfica válida emitida pelo Ágora.",
                    IsAuthentic = true,
                    IsTampered = false,
                    WatermarkSource = inspection.WatermarkSource.ToString(),
                    VerificationCode = inspection.VerificationCode,
                    FileSha256 = inspection.FileSha256,
                    Project = inspection.ProjectPublicId.HasValue
                        ? new VerificationProjectDto
                        {
                            PublicId = inspection.ProjectPublicId.Value,
                            Title = "Projeto registrado no Ágora",
                            AuthorName = inspection.AuthorName ?? "Autor Ágora",
                            PublishedAt = inspection.DownloadedAtUtc ?? DateTime.UtcNow
                        }
                        : null
                });
            }

            var canSeeDownloader = await CanViewDownloaderAsync(project.UserId);
            return Ok(BuildTraceResponse(
                project,
                log,
                inspection.WatermarkSource.ToString(),
                inspection.FileSha256,
                inspection.VerificationCode,
                canSeeDownloader));
        }

        // Sem marca d'água: checa prova de anterioridade via SHA-256 original
        var matchedBySha = await _dbContext.Projects
            .AsNoTracking()
            .Include(p => p.User)
            .FirstOrDefaultAsync(p => p.OriginalFileSha256 == inspection.FileSha256, ct);

        if (matchedBySha is not null)
        {
            return Ok(new VerificationResponseDto
            {
                Status = "OriginalFileMatch",
                Message = "Este arquivo corresponde exatamente (SHA-256) ao documento original publicado no Ágora.",
                IsAuthentic = true,
                IsTampered = false,
                FileSha256 = inspection.FileSha256,
                Project = MapProject(matchedBySha),
                Downloader = null
            });
        }

        return Ok(new VerificationResponseDto
        {
            Status = "NotFound",
            Message = "Este PDF não possui marca de rastreio nem hash original registrado no Ágora.",
            IsAuthentic = false,
            IsTampered = false,
            FileSha256 = inspection.FileSha256
        });
    }

    private async Task<bool> CanViewDownloaderAsync(string projectAuthorId)
    {
        var currentUserId = User?.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(currentUserId))
            return false;

        if (string.Equals(currentUserId, projectAuthorId, StringComparison.Ordinal))
            return true;

        var currentUser = await _userManager.FindByIdAsync(currentUserId);
        return currentUser?.RoleType == UserRole.Professor;
    }

    private static VerificationResponseDto BuildTraceResponse(
        Project project,
        ProjectDownloadLog? log,
        string? watermarkSource,
        string? fileSha256,
        string? verificationCode,
        bool canSeeDownloader)
    {
        return new VerificationResponseDto
        {
            Status = "AuthenticWithTrace",
            Message = "Documento autêntico com rastreio criptográfico emitido pelo Ágora.",
            IsAuthentic = true,
            IsTampered = false,
            WatermarkSource = watermarkSource,
            VerificationCode = verificationCode ?? log?.VerificationCode,
            FileSha256 = fileSha256,
            Project = MapProject(project),
            Downloader = canSeeDownloader && log is not null
                ? new VerificationDownloaderDto
                {
                    Name = log.DownloaderUser?.Name ?? "Usuário",
                    Role = log.DownloaderUser?.RoleType.ToString() ?? string.Empty,
                    Course = log.DownloaderUser?.Course,
                    Action = log.Action,
                    DownloadedAt = log.DownloadedAt
                }
                : null
        };
    }

    private static VerificationProjectDto MapProject(Project project) => new()
    {
        PublicId = project.PublicId,
        Title = project.Title,
        AuthorName = project.User?.Name ?? "Autor Ágora",
        AuthorCourse = project.User?.Course,
        Advisor = project.Advisor,
        Category = project.Category.ToString(),
        PublishedAt = project.CreatedAt,
        OriginalFileSha256 = project.OriginalFileSha256,
        OriginalFileName = project.OriginalFileName
    };
}
