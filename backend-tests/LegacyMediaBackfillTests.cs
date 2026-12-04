using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Nexora.Api.Data;
using Nexora.Api.Dtos.Responses;
using Nexora.Api.Enums;
using Nexora.Api.Helpers;
using Nexora.Api.Models;
using Nexora.Api.Services;

public class LegacyMediaBackfillTests
{
    private static AppDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase($"legacy_media_{Guid.NewGuid()}")
            .Options;
        return new AppDbContext(options);
    }

    private static IConfiguration CreateConfig() =>
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Storage:Container"] = "projects",
            ["Storage:PrivateContainer"] = "agora-private"
        }).Build();

    [Fact]
    public async Task IndexLegacyMediaAsync_NonDestructiveByDefault_IndexesIdempotentlyWithoutMutatingColumns()
    {
        await using var context = CreateContext();
        const string blobPhoto = "https://agorastoragefacens.blob.core.windows.net/projects/u1/profile--aaa.jpg";
        const string blobCover = "https://agorastoragefacens.blob.core.windows.net/projects/u1/cover--bbb.jpg";
        const string blobPdf = "https://agorastoragefacens.blob.core.windows.net/projects/u1/project--ccc.pdf";
        const string localContentImg = "http://localhost:5000/uploads/u1/project-content--ddd.png";
        const string externalLink = "https://github.com/agora/repo";

        context.Users.Add(new ApplicationUser { Id = "u1", Name = "Alice", PhotoUrl = blobPhoto });
        context.Projects.Add(new Project
        {
            Id = 1,
            Title = "Projeto Legado",
            Description = "Desc",
            UserId = "u1",
            ImageUrl = blobCover,
            FileUrl = blobPdf,
            GithubLink = externalLink,
            Category = ProjectCategory.Tcc,
            ThematicArea = ThematicArea.TecnologiaInovacao,
            ContentBlocks =
            [
                new ProjectContentBlock { Type = ProjectContentBlockType.Image, Url = localContentImg, SortOrder = 0 },
                new ProjectContentBlock { Type = ProjectContentBlockType.Link, Url = externalLink, SortOrder = 1 }
            ]
        });
        await context.SaveChangesAsync();

        var service = new LegacyMediaBackfillService(context, CreateConfig());

        var firstInserted = await service.IndexLegacyMediaAsync(rewriteColumns: false);
        var secondInserted = await service.IndexLegacyMediaAsync(rewriteColumns: false);

        Assert.Equal(4, firstInserted);
        Assert.Equal(0, secondInserted);
        Assert.Equal(4, await context.StoredFiles.CountAsync());

        var user = await context.Users.SingleAsync();
        var project = await context.Projects.Include(p => p.ContentBlocks).SingleAsync();
        Assert.Equal(blobPhoto, user.PhotoUrl);
        Assert.Equal(blobCover, project.ImageUrl);
        Assert.Equal(blobPdf, project.FileUrl);
        Assert.Equal(localContentImg, project.ContentBlocks.Single(b => b.Type == ProjectContentBlockType.Image).Url);

        var pdfStored = await context.StoredFiles.SingleAsync(sf => sf.LegacySourceUrl == blobPdf);
        Assert.Equal("projects", pdfStored.ContainerName);
        Assert.Equal("u1/project--ccc.pdf", pdfStored.StorageKey);
        Assert.Equal("project", pdfStored.Kind);
        Assert.Equal("application/pdf", pdfStored.ContentType);
    }

    [Fact]
    public async Task IndexLegacyMediaAsync_WhenRewriteColumnsTrue_RewritesLegacyUrlsToCanonicalMediaPath()
    {
        await using var context = CreateContext();
        const string blobPhoto = "https://agorastoragefacens.blob.core.windows.net/projects/u1/profile--aaa.jpg";
        const string blobCover = "https://agorastoragefacens.blob.core.windows.net/projects/u1/cover--bbb.jpg";
        const string blobPdf = "https://agorastoragefacens.blob.core.windows.net/projects/u1/project--ccc.pdf";
        const string externalLink = "https://github.com/agora/repo";

        context.Users.Add(new ApplicationUser { Id = "u1", Name = "Alice", PhotoUrl = blobPhoto });
        context.Projects.Add(new Project
        {
            Id = 1,
            Title = "Projeto Legado",
            Description = "Desc",
            UserId = "u1",
            ImageUrl = blobCover,
            FileUrl = blobPdf,
            Category = ProjectCategory.Tcc,
            ThematicArea = ThematicArea.TecnologiaInovacao,
            ContentBlocks =
            [
                new ProjectContentBlock { Type = ProjectContentBlockType.Link, Url = externalLink, SortOrder = 0 }
            ]
        });
        await context.SaveChangesAsync();

        var service = new LegacyMediaBackfillService(context, CreateConfig());
        await service.IndexLegacyMediaAsync(rewriteColumns: true);

        var user = await context.Users.SingleAsync();
        var project = await context.Projects.Include(p => p.ContentBlocks).SingleAsync();
        Assert.True(MediaUrlHelper.TryExtractPublicId(user.PhotoUrl, out _));
        Assert.True(MediaUrlHelper.TryExtractPublicId(project.ImageUrl, out _));
        Assert.True(MediaUrlHelper.TryExtractPublicId(project.FileUrl, out _));
        Assert.Equal(externalLink, project.ContentBlocks.Single().Url);
    }

    [Fact]
    public async Task MediaUrlMaskingService_RewritesLegacyBlobAndUploadsUrlsInNestedDtos()
    {
        await using var context = CreateContext();
        const string blobCover = "https://agorastoragefacens.blob.core.windows.net/projects/u1/cover--bbb.jpg";
        const string blobAvatar = "https://agorastoragefacens.blob.core.windows.net/projects/u1/profile--aaa.jpg";
        const string localImg = "http://localhost:5000/uploads/u2/project-content--eee.webp";

        var existingId = Guid.NewGuid();
        context.StoredFiles.Add(new StoredFile
        {
            PublicId = existingId,
            ContainerName = "projects",
            StorageKey = "u1/cover--bbb.jpg",
            Kind = "cover",
            ContentType = "image/jpeg",
            OwnerUserId = "u1",
            LegacySourceUrl = blobCover
        });
        await context.SaveChangesAsync();

        var maskingService = new MediaUrlMaskingService(context, CreateConfig());
        var dto = new ProjectResponseDto
        {
            Id = 1,
            Title = "Teste",
            ImageUrl = blobCover,
            AuthorPhotoUrl = blobAvatar,
            GithubLink = "https://github.com/agora/repo",
            ContentBlocks =
            [
                new ProjectContentBlockResponseDto { Type = "Image", Url = localImg, SortOrder = 0 },
                new ProjectContentBlockResponseDto { Type = "Link", Url = "https://example.org", SortOrder = 1 }
            ],
            Collaborators =
            [
                new CollaboratorDto { Id = "u2", Name = "Bob", PhotoUrl = blobAvatar }
            ]
        };

        await maskingService.MaskObjectAsync(dto);

        Assert.Equal($"/api/media/{existingId:D}", dto.ImageUrl);
        Assert.True(MediaUrlHelper.TryExtractPublicId(dto.AuthorPhotoUrl, out _));
        Assert.True(MediaUrlHelper.TryExtractPublicId(dto.ContentBlocks[0].Url, out _));
        Assert.Equal("https://example.org", dto.ContentBlocks[1].Url);
        Assert.Equal("https://github.com/agora/repo", dto.GithubLink);
        Assert.Equal(dto.AuthorPhotoUrl, dto.Collaborators[0].PhotoUrl);
        Assert.DoesNotContain("blob.core.windows.net", dto.ImageUrl);
        Assert.DoesNotContain("blob.core.windows.net", dto.AuthorPhotoUrl);
    }

    [Fact]
    public async Task MediaUrlMaskingService_MaterializesLazyEnumerableProperty_SoRepeatedEnumerationStaysMasked()
    {
        await using var context = CreateContext();
        const string blobCover = "https://agorastoragefacens.blob.core.windows.net/projects/u1/cover--bbb.jpg";
        var existingId = Guid.NewGuid();
        context.StoredFiles.Add(new StoredFile
        {
            PublicId = existingId,
            ContainerName = "projects",
            StorageKey = "u1/cover--bbb.jpg",
            Kind = "cover",
            ContentType = "image/jpeg",
            OwnerUserId = "u1",
            LegacySourceUrl = blobCover
        });
        await context.SaveChangesAsync();

        var source = new[] { blobCover };
        var paged = new PagedResponseDto<ProjectResponseDto>
        {
            Page = 1,
            PageSize = 10,
            TotalCount = 1,
            Items = source.Select(url => new ProjectResponseDto
            {
                Id = 1,
                Title = "Projeto Lazy",
                ImageUrl = url
            })
        };

        var maskingService = new MediaUrlMaskingService(context, CreateConfig());
        await maskingService.MaskObjectAsync(paged);

        var first = paged.Items.ToList();
        var second = paged.Items.ToList();

        Assert.Single(first);
        Assert.Single(second);
        Assert.Equal($"/api/media/{existingId:D}", first[0].ImageUrl);
        Assert.Equal($"/api/media/{existingId:D}", second[0].ImageUrl);
        Assert.DoesNotContain("blob.core.windows.net", first[0].ImageUrl);
        Assert.DoesNotContain("blob.core.windows.net", second[0].ImageUrl);
    }

    [Fact]
    public async Task MediaUrlMaskingService_MaterializesTopLevelLazyEnumerable_AndReturnsMaskedList()
    {
        await using var context = CreateContext();
        const string blobCover = "https://agorastoragefacens.blob.core.windows.net/projects/u1/cover--bbb.jpg";
        var existingId = Guid.NewGuid();
        context.StoredFiles.Add(new StoredFile
        {
            PublicId = existingId,
            ContainerName = "projects",
            StorageKey = "u1/cover--bbb.jpg",
            Kind = "cover",
            ContentType = "image/jpeg",
            OwnerUserId = "u1",
            LegacySourceUrl = blobCover
        });
        await context.SaveChangesAsync();

        var source = new[] { blobCover };
        var lazyRoot = source.Select(url => new ProjectResponseDto
        {
            Id = 1,
            Title = "Root Lazy",
            ImageUrl = url
        });

        var maskingService = new MediaUrlMaskingService(context, CreateConfig());
        var masked = await maskingService.MaskObjectAsync(lazyRoot);

        var typed = Assert.IsAssignableFrom<IEnumerable<ProjectResponseDto>>(masked);
        var first = typed.ToList();
        var second = typed.ToList();

        Assert.Single(first);
        Assert.Single(second);
        Assert.Equal($"/api/media/{existingId:D}", first[0].ImageUrl);
        Assert.Equal($"/api/media/{existingId:D}", second[0].ImageUrl);
        Assert.DoesNotContain("blob.core.windows.net", first[0].ImageUrl);
        Assert.DoesNotContain("blob.core.windows.net", second[0].ImageUrl);
    }

    [Fact]
    public async Task MediaUrlMaskingService_TraversesAnonymousTypeWrappers()
    {
        await using var context = CreateContext();
        const string blobCover = "https://agorastoragefacens.blob.core.windows.net/projects/u1/cover--bbb.jpg";
        var existingId = Guid.NewGuid();
        context.StoredFiles.Add(new StoredFile
        {
            PublicId = existingId,
            ContainerName = "projects",
            StorageKey = "u1/cover--bbb.jpg",
            Kind = "cover",
            ContentType = "image/jpeg",
            OwnerUserId = "u1",
            LegacySourceUrl = blobCover
        });
        await context.SaveChangesAsync();

        var wrapper = new
        {
            items = new List<ProjectResponseDto>
            {
                new()
                {
                    Id = 1,
                    Title = "Wrapper Anônimo",
                    ImageUrl = blobCover
                }
            }
        };

        var maskingService = new MediaUrlMaskingService(context, CreateConfig());
        await maskingService.MaskObjectAsync(wrapper);

        Assert.Equal($"/api/media/{existingId:D}", wrapper.items[0].ImageUrl);
        Assert.DoesNotContain("blob.core.windows.net", wrapper.items[0].ImageUrl);
    }
}
