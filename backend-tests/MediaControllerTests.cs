using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nexora.Api.Controllers;
using Nexora.Api.Data;
using Nexora.Api.Enums;
using Nexora.Api.Helpers;
using Nexora.Api.Interfaces;
using Nexora.Api.Models;

public class MediaControllerTests
{
    private sealed class FakeStorageService : IStorageService
    {
        private readonly Dictionary<Guid, byte[]> _blobs = new();

        public void Seed(StoredFile file, byte[] bytes) => _blobs[file.PublicId] = bytes;

        public Task<string> UploadFileAsync(IFormFile file, string userId, string filePrefix) =>
            throw new NotSupportedException();

        public Task<StoredFile> UploadStoredFileAsync(IFormFile file, string userId, string filePrefix, CancellationToken ct = default) =>
            throw new NotSupportedException();

        public Task<StoredFile?> FindStoredFileAsync(string? mediaUrlOrReference, CancellationToken ct = default) =>
            throw new NotSupportedException();

        public Task<byte[]?> ReadAllBytesAsync(StoredFile storedFile, CancellationToken ct = default) =>
            Task.FromResult(_blobs.TryGetValue(storedFile.PublicId, out var bytes) ? bytes : null);

        public Task<Stream?> OpenReadAsync(StoredFile storedFile, CancellationToken ct = default) =>
            Task.FromResult<Stream?>(_blobs.TryGetValue(storedFile.PublicId, out var bytes) ? new MemoryStream(bytes) : null);
    }

    private static AppDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase($"media_ctrl_{Guid.NewGuid()}")
            .Options;
        return new AppDbContext(options);
    }

    private static MediaController CreateController(AppDbContext context, IStorageService storage, string? userId = null, string? ifNoneMatch = null)
    {
        var httpContext = new DefaultHttpContext();
        if (!string.IsNullOrEmpty(userId))
        {
            httpContext.User = new ClaimsPrincipal(new ClaimsIdentity(
                [new Claim(ClaimTypes.NameIdentifier, userId)], "TestAuth"));
        }
        if (!string.IsNullOrEmpty(ifNoneMatch))
            httpContext.Request.Headers.IfNoneMatch = ifNoneMatch;

        return new MediaController(context, storage)
        {
            ControllerContext = new ControllerContext { HttpContext = httpContext }
        };
    }

    [Fact]
    public async Task GetMedia_Returns403ForPdfFiles()
    {
        await using var context = CreateContext();
        var storage = new FakeStorageService();
        var pdfFile = new StoredFile
        {
            PublicId = Guid.NewGuid(),
            ContainerName = "agora-private",
            StorageKey = "author/doc.pdf",
            Kind = "project",
            ContentType = "application/pdf",
            Sha256 = new string('a', 64),
            OwnerUserId = "author"
        };
        context.StoredFiles.Add(pdfFile);
        await context.SaveChangesAsync();
        storage.Seed(pdfFile, "%PDF-1.4"u8.ToArray());

        var controller = CreateController(context, storage, userId: "author");
        var result = await controller.GetMedia(pdfFile.PublicId, CancellationToken.None);

        var status = Assert.IsAssignableFrom<IActionResult>(result);
        Assert.True(status is ForbidResult || (status as StatusCodeResult)?.StatusCode == 403);
    }

    [Fact]
    public async Task GetMedia_ReturnsPublicImageWithCacheHeadersAndHandles304()
    {
        await using var context = CreateContext();
        var storage = new FakeStorageService();
        var imgId = Guid.NewGuid();
        var imgFile = new StoredFile
        {
            PublicId = imgId,
            ContainerName = "agora-private",
            StorageKey = "author/cover.jpg",
            Kind = "cover",
            ContentType = "image/jpeg",
            Sha256 = "abc123sha",
            OwnerUserId = "author"
        };
        context.StoredFiles.Add(imgFile);
        context.Projects.Add(new Project
        {
            Title = "Projeto Público",
            Description = "Desc",
            UserId = "author",
            ImageUrl = MediaUrlHelper.BuildMediaUrl(imgId),
            IsPrivate = false,
            Category = ProjectCategory.Tcc,
            ThematicArea = ThematicArea.TecnologiaInovacao
        });
        await context.SaveChangesAsync();
        storage.Seed(imgFile, [0xFF, 0xD8, 0xFF, 0xE0]);

        var controller = CreateController(context, storage);
        var result = await controller.GetMedia(imgId, CancellationToken.None);

        var fileResult = Assert.IsType<FileStreamResult>(result);
        Assert.Equal("image/jpeg", fileResult.ContentType);
        Assert.Equal("public, max-age=86400", controller.Response.Headers.CacheControl.ToString());
        Assert.Equal("nosniff", controller.Response.Headers["X-Content-Type-Options"].ToString());
        var etag = controller.Response.Headers.ETag.ToString();
        Assert.False(string.IsNullOrWhiteSpace(etag));

        var cachedController = CreateController(context, storage, ifNoneMatch: etag);
        var cachedResult = await cachedController.GetMedia(imgId, CancellationToken.None);
        var statusCodeResult = Assert.IsType<StatusCodeResult>(cachedResult);
        Assert.Equal(304, statusCodeResult.StatusCode);
    }

    [Fact]
    public async Task GetMedia_PrivateProjectImage_BlocksAnonymousAndStrangers_AllowsAuthorAndCollaborator()
    {
        await using var context = CreateContext();
        var storage = new FakeStorageService();
        var imgId = Guid.NewGuid();
        var imgFile = new StoredFile
        {
            PublicId = imgId,
            ContainerName = "agora-private",
            StorageKey = "author/secret-diagram.png",
            Kind = "project-content",
            ContentType = "image/png",
            Sha256 = "privatesha",
            OwnerUserId = "author"
        };
        context.StoredFiles.Add(imgFile);
        context.Users.AddRange(
            new ApplicationUser { Id = "author", Name = "Autor" },
            new ApplicationUser { Id = "collab", Name = "Colaborador" },
            new ApplicationUser { Id = "stranger", Name = "Estranho" });
        context.Projects.Add(new Project
        {
            Title = "Projeto Privado",
            Description = "Desc",
            UserId = "author",
            IsPrivate = true,
            Category = ProjectCategory.Tcc,
            ThematicArea = ThematicArea.TecnologiaInovacao,
            Collaborators = [new ProjectCollaborator { UserId = "collab" }],
            ContentBlocks = [new ProjectContentBlock { Type = ProjectContentBlockType.Image, Url = MediaUrlHelper.BuildMediaUrl(imgId), SortOrder = 0 }]
        });
        await context.SaveChangesAsync();
        storage.Seed(imgFile, [137, 80, 78, 71]);

        Assert.IsType<NotFoundResult>(await CreateController(context, storage, userId: null).GetMedia(imgId, CancellationToken.None));
        Assert.IsType<NotFoundResult>(await CreateController(context, storage, userId: "stranger").GetMedia(imgId, CancellationToken.None));

        var authorCtrl = CreateController(context, storage, userId: "author");
        Assert.IsType<FileStreamResult>(await authorCtrl.GetMedia(imgId, CancellationToken.None));
        Assert.Equal("private, no-store", authorCtrl.Response.Headers.CacheControl.ToString());

        var collabCtrl = CreateController(context, storage, userId: "collab");
        Assert.IsType<FileStreamResult>(await collabCtrl.GetMedia(imgId, CancellationToken.None));
    }

    [Fact]
    public async Task GetMedia_UnlinkedImage_OnlyAccessibleByOwner()
    {
        await using var context = CreateContext();
        var storage = new FakeStorageService();
        var imgId = Guid.NewGuid();
        var imgFile = new StoredFile
        {
            PublicId = imgId,
            ContainerName = "agora-private",
            StorageKey = "uploader/draft.webp",
            Kind = "cover",
            ContentType = "image/webp",
            Sha256 = "draftsha",
            OwnerUserId = "uploader"
        };
        context.StoredFiles.Add(imgFile);
        await context.SaveChangesAsync();
        storage.Seed(imgFile, [1, 2, 3, 4]);

        Assert.IsType<NotFoundResult>(await CreateController(context, storage, userId: null).GetMedia(imgId, CancellationToken.None));
        Assert.IsType<NotFoundResult>(await CreateController(context, storage, userId: "other").GetMedia(imgId, CancellationToken.None));
        Assert.IsType<FileStreamResult>(await CreateController(context, storage, userId: "uploader").GetMedia(imgId, CancellationToken.None));
    }
}
