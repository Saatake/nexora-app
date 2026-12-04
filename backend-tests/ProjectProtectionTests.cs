using System.Reflection;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Nexora.Api.Controllers;
using Nexora.Api.Data;
using Nexora.Api.Dtos.Requests;
using Nexora.Api.Dtos.Responses;
using Nexora.Api.Enums;
using Nexora.Api.Helpers;
using Nexora.Api.Interfaces;
using Nexora.Api.Models;
using Nexora.Api.Repositories;
using Nexora.Api.Results;
using Nexora.Api.Services;
using PdfSharp.Pdf;

public class ProjectProtectionTests
{
    private sealed class FakeStorageService : IStorageService
    {
        private readonly Dictionary<Guid, byte[]> _data = new();
        private readonly AppDbContext _context;

        public FakeStorageService(AppDbContext context) => _context = context;

        public StoredFile SeedPdf(string ownerId, byte[] bytes, string fileName = "tcc.pdf")
        {
            var sha = Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(bytes));
            var stored = new StoredFile
            {
                PublicId = Guid.NewGuid(),
                StorageKey = $"{ownerId}/project--{Guid.NewGuid():N}.pdf",
                ContainerName = "agora-private",
                Kind = "project",
                ContentType = "application/pdf",
                OriginalFileName = fileName,
                SizeBytes = bytes.LongLength,
                Sha256 = sha,
                OwnerUserId = ownerId
            };
            _context.StoredFiles.Add(stored);
            _context.SaveChanges();
            _data[stored.PublicId] = bytes;
            return stored;
        }

        public Task<string> UploadFileAsync(IFormFile file, string userId, string filePrefix) => throw new NotSupportedException();
        public Task<StoredFile> UploadStoredFileAsync(IFormFile file, string userId, string filePrefix, CancellationToken ct = default) => throw new NotSupportedException();

        public async Task<StoredFile?> FindStoredFileAsync(string? mediaUrlOrReference, CancellationToken ct = default)
        {
            if (MediaUrlHelper.TryExtractPublicId(mediaUrlOrReference, out var publicId))
                return await _context.StoredFiles.FirstOrDefaultAsync(sf => sf.PublicId == publicId, ct);
            return null;
        }

        public Task<byte[]?> ReadAllBytesAsync(StoredFile storedFile, CancellationToken ct = default) =>
            Task.FromResult(_data.TryGetValue(storedFile.PublicId, out var bytes) ? bytes : null);

        public Task<Stream?> OpenReadAsync(StoredFile storedFile, CancellationToken ct = default) =>
            Task.FromResult<Stream?>(_data.TryGetValue(storedFile.PublicId, out var bytes) ? new MemoryStream(bytes) : null);
    }

    private sealed class StubAiReviewService : IAiReviewService
    {
        public Task<AiReviewResult> ReviewProjectAsync(Project project) =>
            Task.FromResult(new AiReviewResult { Succeeded = true, Data = new AiReviewResponseDto { Average = 9.0 } });

        public Task<ProjectPdfExtractResponseDto> ExtractFromPdfAsync(byte[] pdfBytes, string fileName) =>
            throw new NotSupportedException();
    }

    private static AppDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase($"proj_prot_{Guid.NewGuid()}")
            .Options;
        return new AppDbContext(options);
    }

    private static UserManager<ApplicationUser> CreateUserManager(AppDbContext context) =>
        new(
            new UserStore<ApplicationUser>(context),
            null!,
            new PasswordHasher<ApplicationUser>(),
            null!,
            null!,
            null!,
            null!,
            null!,
            null!);

    private static PdfWatermarkService CreateWatermarkService()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Key"] = "A7fK9xQ2mL8pZrT5vWcN4yHjU6sB3eD1",
                ["Security:WatermarkHmacKey"] = "test-hmac-secret-key-for-unit-tests"
            })
            .Build();
        return new PdfWatermarkService(config);
    }

    private static byte[] CreateSamplePdf()
    {
        using var doc = new PdfDocument();
        var font = new PdfDictionary(doc);
        font.Elements["/Type"] = new PdfName("/Font");
        font.Elements["/Subtype"] = new PdfName("/Type1");
        font.Elements["/BaseFont"] = new PdfName("/Helvetica");
        doc.Internals.AddObject(font);

        var page = doc.AddPage();
        var resources = new PdfDictionary(doc);
        var fonts = new PdfDictionary(doc);
        fonts.Elements["/F1"] = font.Reference!;
        resources.Elements["/Font"] = fonts;
        page.Elements["/Resources"] = resources;
        page.Contents.AppendContent().CreateStream(Encoding.ASCII.GetBytes("BT /F1 12 Tf 72 720 Td (TCC Original Agora) Tj ET\n"));

        using var ms = new MemoryStream();
        doc.Save(ms, false);
        return ms.ToArray();
    }

    private static ProjectController CreateController(
        AppDbContext context,
        FakeStorageService storage,
        PdfWatermarkService watermarkService,
        string? userId = null)
    {
        var userManager = CreateUserManager(context);
        var repo = new ProjectRepository(context);
        var ai = new StubAiReviewService();
        var projectService = new ProjectService(repo, userManager, ai, storage);
        var badgeService = new BadgeService(context);

        var controller = new ProjectController(
            projectService, repo, userManager, badgeService, ai, storage, watermarkService, context);

        var httpContext = new DefaultHttpContext();
        if (!string.IsNullOrEmpty(userId))
        {
            httpContext.User = new ClaimsPrincipal(new ClaimsIdentity(
                [new Claim(ClaimTypes.NameIdentifier, userId)], "TestAuth"));
        }
        controller.ControllerContext = new ControllerContext { HttpContext = httpContext };
        return controller;
    }

    [Fact]
    public async Task Create_RejectsProjectWithoutPdfFileUrl()
    {
        await using var context = CreateContext();
        context.Users.Add(new ApplicationUser { Id = "author", Name = "Autor", RoleType = UserRole.Estudante });
        await context.SaveChangesAsync();

        var storage = new FakeStorageService(context);
        var controller = CreateController(context, storage, CreateWatermarkService(), userId: "author");

        var result = await controller.Create(new CreateProjectRequestDto
        {
            Title = "Sem PDF",
            Description = "Descrição",
            Category = ProjectCategory.Tcc,
            ThematicArea = ThematicArea.TecnologiaInovacao,
            FileUrl = ""
        });

        Assert.IsType<BadRequestObjectResult>(result);
    }

    [Fact]
    public async Task Download_RequiresAuthorizeAttribute_AndBlocksPrivateProjectForStrangers()
    {
        var downloadMethod = typeof(ProjectController).GetMethod(nameof(ProjectController.Download))!;
        Assert.NotNull(downloadMethod.GetCustomAttribute<AuthorizeAttribute>());
        Assert.Null(downloadMethod.GetCustomAttribute<AllowAnonymousAttribute>());

        await using var context = CreateContext();
        context.Users.AddRange(
            new ApplicationUser { Id = "author", Name = "Autor", RoleType = UserRole.Estudante },
            new ApplicationUser { Id = "stranger", Name = "Estranho", RoleType = UserRole.Estudante });
        await context.SaveChangesAsync();

        var storage = new FakeStorageService(context);
        var storedPdf = storage.SeedPdf("author", CreateSamplePdf());
        var project = new Project
        {
            PublicId = Guid.NewGuid(),
            Title = "Privado",
            Description = "Desc",
            UserId = "author",
            IsPrivate = true,
            FileUrl = MediaUrlHelper.BuildMediaUrl(storedPdf.PublicId),
            Category = ProjectCategory.Tcc,
            ThematicArea = ThematicArea.TecnologiaInovacao
        };
        context.Projects.Add(project);
        await context.SaveChangesAsync();

        var controller = CreateController(context, storage, CreateWatermarkService(), userId: "stranger");
        var result = await controller.Download(project.PublicId, mode: "download", CancellationToken.None);

        Assert.IsType<NotFoundObjectResult>(result);
    }

    [Fact]
    public async Task Download_ViewMode_WatermarksPdfWithoutIncrementingCount_ThenRecordDownloadIncrements()
    {
        await using var context = CreateContext();
        context.Users.AddRange(
            new ApplicationUser { Id = "author", Name = "João Autor", RoleType = UserRole.Estudante },
            new ApplicationUser { Id = "reader1", Name = "Leitor Um", RoleType = UserRole.Estudante });
        await context.SaveChangesAsync();

        var storage = new FakeStorageService(context);
        var pdfBytes = CreateSamplePdf();
        var storedPdf = storage.SeedPdf("author", pdfBytes, "meu-tcc.pdf");
        var project = new Project
        {
            PublicId = Guid.NewGuid(),
            Title = "Meu TCC",
            Description = "Desc",
            UserId = "author",
            FileUrl = MediaUrlHelper.BuildMediaUrl(storedPdf.PublicId),
            OriginalFileName = "meu-tcc.pdf",
            OriginalFileSha256 = storedPdf.Sha256,
            Category = ProjectCategory.Tcc,
            ThematicArea = ThematicArea.TecnologiaInovacao
        };
        context.Projects.Add(project);
        await context.SaveChangesAsync();

        var watermarkService = CreateWatermarkService();
        var controller = CreateController(context, storage, watermarkService, userId: "reader1");
        var result = await controller.Download(project.PublicId, mode: "view", CancellationToken.None);

        var fileResult = Assert.IsType<FileContentResult>(result);
        Assert.Equal("application/pdf", fileResult.ContentType);
        var code = controller.Response.Headers["X-Agora-Verification-Code"].ToString();
        Assert.Matches("^AGR-[A-Z2-9]{4}-[A-Z2-9]{4}$", code);

        var inspected = watermarkService.InspectPdf(fileResult.FileContents);
        Assert.Equal(PdfInspectionStatus.AuthenticWithTrace, inspected.Status);
        Assert.Equal("João Autor", inspected.AuthorName);
        Assert.Equal(code, inspected.VerificationCode);

        Assert.Equal(0, (await context.Projects.SingleAsync()).DownloadCount);
        var log = await context.ProjectDownloadLogs.SingleAsync();
        Assert.Equal("View", log.Action);
        Assert.Equal("reader1", log.DownloaderUserId);

        var recordResult = await controller.RecordDownload(project.PublicId, code, CancellationToken.None);
        Assert.IsType<OkObjectResult>(recordResult);
        Assert.Equal(1, (await context.Projects.SingleAsync()).DownloadCount);
        Assert.Equal("Download", (await context.ProjectDownloadLogs.SingleAsync()).Action);
    }

    [Fact]
    public async Task GetDownloadLogs_IsRestrictedToAuthorCollaboratorAndProfessor()
    {
        await using var context = CreateContext();
        context.Users.AddRange(
            new ApplicationUser { Id = "author", Name = "Autor", RoleType = UserRole.Estudante },
            new ApplicationUser { Id = "collab", Name = "Colab", RoleType = UserRole.Estudante },
            new ApplicationUser { Id = "prof", Name = "Professor", RoleType = UserRole.Professor },
            new ApplicationUser { Id = "stranger", Name = "Estranho", RoleType = UserRole.Estudante });
        var project = new Project
        {
            PublicId = Guid.NewGuid(),
            Title = "Projeto",
            Description = "Desc",
            UserId = "author",
            Category = ProjectCategory.Tcc,
            ThematicArea = ThematicArea.TecnologiaInovacao,
            Collaborators = [new ProjectCollaborator { UserId = "collab" }]
        };
        context.Projects.Add(project);
        await context.SaveChangesAsync();

        var storage = new FakeStorageService(context);
        var wm = CreateWatermarkService();

        Assert.IsType<ForbidResult>(await CreateController(context, storage, wm, "stranger").GetDownloadLogs(project.PublicId, CancellationToken.None));
        Assert.IsType<OkObjectResult>(await CreateController(context, storage, wm, "author").GetDownloadLogs(project.PublicId, CancellationToken.None));
        Assert.IsType<OkObjectResult>(await CreateController(context, storage, wm, "collab").GetDownloadLogs(project.PublicId, CancellationToken.None));
        Assert.IsType<OkObjectResult>(await CreateController(context, storage, wm, "prof").GetDownloadLogs(project.PublicId, CancellationToken.None));
    }

    [Fact]
    public async Task AiReview_BlocksUsersWithoutAiAccessAndPrivateThirdParties()
    {
        await using var context = CreateContext();
        context.Users.AddRange(
            new ApplicationUser { Id = "author", Name = "Autor", RoleType = UserRole.Estudante, FeatureTags = "ai" },
            new ApplicationUser { Id = "basic", Name = "Sem IA", RoleType = UserRole.Estudante },
            new ApplicationUser { Id = "prof", Name = "Prof", RoleType = UserRole.Professor });
        var project = new Project
        {
            PublicId = Guid.NewGuid(),
            Title = "Privado",
            Description = "Desc",
            UserId = "author",
            IsPrivate = true,
            Category = ProjectCategory.Tcc,
            ThematicArea = ThematicArea.TecnologiaInovacao
        };
        context.Projects.Add(project);
        await context.SaveChangesAsync();

        var storage = new FakeStorageService(context);
        var wm = CreateWatermarkService();

        var noAccess = await CreateController(context, storage, wm, "basic").AiReview(project.PublicId);
        var noAccessStatus = Assert.IsType<ObjectResult>(noAccess);
        Assert.Equal(403, noAccessStatus.StatusCode);

        var strangerProf = await CreateController(context, storage, wm, "prof").AiReview(project.PublicId);
        Assert.IsType<NotFoundObjectResult>(strangerProf);
    }

    [Fact]
    public async Task ProjectService_GetByIdAsync_MasksRawFileUrlAndSha256ByViewerRole()
    {
        await using var context = CreateContext();
        context.Users.Add(new ApplicationUser { Id = "author", Name = "Autor", RoleType = UserRole.Estudante });
        var mediaUrl = MediaUrlHelper.BuildMediaUrl(Guid.NewGuid());
        var project = new Project
        {
            PublicId = Guid.NewGuid(),
            Title = "Projeto",
            Description = "Desc",
            UserId = "author",
            FileUrl = mediaUrl,
            OriginalFileName = "tcc.pdf",
            OriginalFileSha256 = new string('b', 64),
            Category = ProjectCategory.Tcc,
            ThematicArea = ThematicArea.TecnologiaInovacao
        };
        context.Projects.Add(project);
        await context.SaveChangesAsync();

        var service = new ProjectService(new ProjectRepository(context), CreateUserManager(context), new StubAiReviewService());

        var studentView = await service.GetByIdAsync(project.Id, viewerUserId: "other-student", viewerIsProfessor: false);
        Assert.True(studentView.Data!.HasFile);
        Assert.Equal(string.Empty, studentView.Data.FileUrl);
        Assert.Null(studentView.Data.OriginalFileSha256);

        var profView = await service.GetByIdAsync(project.Id, viewerUserId: "prof", viewerIsProfessor: true);
        Assert.True(profView.Data!.HasFile);
        Assert.Equal(string.Empty, profView.Data.FileUrl);
        Assert.Equal(new string('b', 64), profView.Data.OriginalFileSha256);

        var authorView = await service.GetByIdAsync(project.Id, viewerUserId: "author", viewerIsProfessor: false);
        Assert.True(authorView.Data!.HasFile);
        Assert.Equal(mediaUrl, authorView.Data.FileUrl);
        Assert.Equal(new string('b', 64), authorView.Data.OriginalFileSha256);
    }

    [Fact]
    public void PortfolioController_ToResponse_MasksFileUrlAndDocumentUrlsAndExposesPublicIdAndHasFile()
    {
        var pubId = Guid.NewGuid();
        var portfolio = new Portfolio
        {
            User = new ApplicationUser { Name = "Autora" },
            Projects =
            [
                new PortfolioProject
                {
                    SortOrder = 0,
                    Project = new Project
                    {
                        Id = 1,
                        PublicId = pubId,
                        Title = "Projeto",
                        Description = "Desc",
                        FileUrl = "/api/media/11111111-2222-3333-4444-555555555555",
                        ContentBlocks =
                        [
                            new ProjectContentBlock
                            {
                                Id = 99,
                                Type = ProjectContentBlockType.Document,
                                Url = "/api/media/22222222-2222-3333-4444-555555555555",
                                Caption = "Anexo",
                                SortOrder = 0
                            }
                        ]
                    }
                }
            ]
        };

        var mapper = typeof(PortfolioController).GetMethod("ToResponse", BindingFlags.NonPublic | BindingFlags.Static)!;
        var response = Assert.IsType<PortfolioResponseDto>(mapper.Invoke(null, [portfolio, false]));

        var item = Assert.Single(response.Projects);
        Assert.Equal(pubId, item.PublicId);
        Assert.True(item.HasFile);
        Assert.Null(item.FileUrl);
        Assert.Null(Assert.Single(item.ContentBlocks).Url);
    }
}
