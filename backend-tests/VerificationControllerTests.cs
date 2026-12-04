using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Nexora.Api.Controllers;
using Nexora.Api.Data;
using Nexora.Api.Dtos.Responses;
using Nexora.Api.Enums;
using Nexora.Api.Interfaces;
using Nexora.Api.Models;
using Nexora.Api.Services;
using PdfSharp.Pdf;
using PdfSharp.Pdf.IO;

public class VerificationControllerTests
{
    private static AppDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase($"verify_ctrl_{Guid.NewGuid()}")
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
                ["Security:WatermarkHmacKey"] = "verify-controller-hmac-secret-key"
            })
            .Build();
        return new PdfWatermarkService(config);
    }

    private static byte[] CreateSamplePdf(string bodyText = "Conteudo Academico")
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
        page.Contents.AppendContent().CreateStream(Encoding.ASCII.GetBytes($"BT /F1 12 Tf 72 720 Td ({bodyText}) Tj ET\n"));

        using var ms = new MemoryStream();
        doc.Save(ms, false);
        return ms.ToArray();
    }

    private static IFormFile AsFormFile(byte[] bytes, string fileName = "doc.pdf")
    {
        var stream = new MemoryStream(bytes);
        return new FormFile(stream, 0, bytes.Length, "file", fileName)
        {
            Headers = new HeaderDictionary(),
            ContentType = "application/pdf"
        };
    }

    private static VerificationController CreateController(
        AppDbContext context,
        PdfWatermarkService watermarkService,
        string? userId = null)
    {
        var controller = new VerificationController(context, CreateUserManager(context), watermarkService);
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
    public async Task VerifyByCode_HidesDownloaderForAnonymousAndThirdPartyStudents_ShowsForAuthorAndProfessor()
    {
        await using var context = CreateContext();
        var author = new ApplicationUser { Id = "author", Name = "Maria Autora", Course = "Engenharia", RoleType = UserRole.Estudante };
        var downloader = new ApplicationUser { Id = "dl", Name = "Carlos Baixador", Course = "Computação", RoleType = UserRole.Estudante };
        var student3 = new ApplicationUser { Id = "st3", Name = "Outro Aluno", RoleType = UserRole.Estudante };
        var prof = new ApplicationUser { Id = "prof", Name = "Prof. Silva", RoleType = UserRole.Professor };
        context.Users.AddRange(author, downloader, student3, prof);

        var project = new Project
        {
            Id = 10,
            PublicId = Guid.NewGuid(),
            Title = "Robótica Educacional",
            Description = "Desc",
            UserId = "author",
            Category = ProjectCategory.IniciacaoCientifica,
            ThematicArea = ThematicArea.EngenhariaIndustria
        };
        context.Projects.Add(project);
        context.ProjectDownloadLogs.Add(new ProjectDownloadLog
        {
            VerificationCode = "AGR-ABCD-2345",
            ProjectId = 10,
            DownloaderUserId = "dl",
            Action = "Download",
            DownloadedAt = new DateTime(2026, 12, 3, 12, 0, 0, DateTimeKind.Utc),
            WatermarkSignature = new string('f', 64)
        });
        await context.SaveChangesAsync();

        var wm = CreateWatermarkService();

        var anonOk = Assert.IsType<OkObjectResult>(await CreateController(context, wm, null).VerifyByCode("agr-abcd-2345", CancellationToken.None));
        var anonDto = Assert.IsType<VerificationResponseDto>(anonOk.Value);
        Assert.Equal("AuthenticWithTrace", anonDto.Status);
        Assert.True(anonDto.IsAuthentic);
        Assert.Equal("Robótica Educacional", anonDto.Project!.Title);
        Assert.Null(anonDto.Downloader);

        var studentOk = Assert.IsType<OkObjectResult>(await CreateController(context, wm, "st3").VerifyByCode("AGR-ABCD-2345", CancellationToken.None));
        Assert.Null(Assert.IsType<VerificationResponseDto>(studentOk.Value).Downloader);

        var authorOk = Assert.IsType<OkObjectResult>(await CreateController(context, wm, "author").VerifyByCode("AGR-ABCD-2345", CancellationToken.None));
        var authorDto = Assert.IsType<VerificationResponseDto>(authorOk.Value);
        Assert.NotNull(authorDto.Downloader);
        Assert.Equal("Carlos Baixador", authorDto.Downloader!.Name);

        var profOk = Assert.IsType<OkObjectResult>(await CreateController(context, wm, "prof").VerifyByCode("AGR-ABCD-2345", CancellationToken.None));
        var profDto = Assert.IsType<VerificationResponseDto>(profOk.Value);
        Assert.NotNull(profDto.Downloader);
        Assert.Equal("Carlos Baixador", profDto.Downloader!.Name);
    }

    [Fact]
    public async Task VerifyByPdf_StrippedMetadataWatermarkedPdf_ReturnsAuthenticWithTraceAndRespectsVisibility()
    {
        await using var context = CreateContext();
        var wm = CreateWatermarkService();
        var author = new ApplicationUser { Id = "author", Name = "Maria Autora", RoleType = UserRole.Estudante };
        var downloader = new ApplicationUser { Id = "dl", Name = "Baixador", RoleType = UserRole.Estudante };
        var prof = new ApplicationUser { Id = "prof", Name = "Prof", RoleType = UserRole.Professor };
        context.Users.AddRange(author, downloader, prof);

        var projectId = Guid.NewGuid();
        var code = wm.GenerateVerificationCode();
        var stamped = wm.ApplyInvisibleWatermark(
            CreateSamplePdf(),
            new WatermarkMetadata(projectId, "Maria Autora", code, DateTime.UtcNow));

        using var ms = new MemoryStream(stamped.PdfBytes);
        using var doc = PdfReader.Open(ms, PdfDocumentOpenMode.Modify);
        doc.Info.Elements.Clear();
        using var stripped = new MemoryStream();
        doc.Save(stripped, false);

        context.Projects.Add(new Project
        {
            Id = 20,
            PublicId = projectId,
            Title = "Sistema Solar",
            Description = "Desc",
            UserId = "author",
            Category = ProjectCategory.Tcc,
            ThematicArea = ThematicArea.TecnologiaInovacao
        });
        context.ProjectDownloadLogs.Add(new ProjectDownloadLog
        {
            VerificationCode = code,
            ProjectId = 20,
            DownloaderUserId = "dl",
            Action = "Download",
            DownloadedAt = DateTime.UtcNow,
            WatermarkSignature = stamped.SignatureHex
        });
        await context.SaveChangesAsync();

        var bytes = stripped.ToArray();
        var anonDto = Assert.IsType<VerificationResponseDto>(
            Assert.IsType<OkObjectResult>(await CreateController(context, wm, null).VerifyByPdf(AsFormFile(bytes), CancellationToken.None)).Value);
        Assert.Equal("AuthenticWithTrace", anonDto.Status);
        Assert.Equal("InvisiblePageLayer", anonDto.WatermarkSource);
        Assert.Equal("Maria Autora", anonDto.Project!.AuthorName);
        Assert.Null(anonDto.Downloader);

        var profDto = Assert.IsType<VerificationResponseDto>(
            Assert.IsType<OkObjectResult>(await CreateController(context, wm, "prof").VerifyByPdf(AsFormFile(bytes), CancellationToken.None)).Value);
        Assert.NotNull(profDto.Downloader);
        Assert.Equal("Baixador", profDto.Downloader!.Name);
    }

    [Fact]
    public async Task VerifyByPdf_OriginalUnwatermarkedPdf_MatchesByOriginalSha256()
    {
        await using var context = CreateContext();
        var wm = CreateWatermarkService();
        var original = CreateSamplePdf("Trabalho Original");
        var sha = wm.ComputeSha256Hex(original);

        context.Users.Add(new ApplicationUser { Id = "author", Name = "Lucas Autor", RoleType = UserRole.Estudante });
        context.Projects.Add(new Project
        {
            PublicId = Guid.NewGuid(),
            Title = "Pesquisa Original",
            Description = "Desc",
            UserId = "author",
            OriginalFileSha256 = sha,
            OriginalFileName = "pesquisa.pdf",
            Category = ProjectCategory.PesquisaCientifica,
            ThematicArea = ThematicArea.SaudeBiotecnologia
        });
        await context.SaveChangesAsync();

        var result = await CreateController(context, wm, "author").VerifyByPdf(AsFormFile(original), CancellationToken.None);
        var dto = Assert.IsType<VerificationResponseDto>(Assert.IsType<OkObjectResult>(result).Value);

        Assert.Equal("OriginalFileMatch", dto.Status);
        Assert.True(dto.IsAuthentic);
        Assert.Equal("Pesquisa Original", dto.Project!.Title);
        Assert.Equal("Lucas Autor", dto.Project.AuthorName);
        Assert.Null(dto.Downloader);
    }

    [Fact]
    public async Task VerifyByPdf_UnknownPdf_ReturnsNotFoundStatus()
    {
        await using var context = CreateContext();
        var wm = CreateWatermarkService();
        var unknown = CreateSamplePdf("PDF Desconhecido");

        var result = await CreateController(context, wm, null).VerifyByPdf(AsFormFile(unknown), CancellationToken.None);
        var dto = Assert.IsType<VerificationResponseDto>(Assert.IsType<OkObjectResult>(result).Value);

        Assert.Equal("NotFound", dto.Status);
        Assert.False(dto.IsAuthentic);
        Assert.False(dto.IsTampered);
    }
}
