using Nexora.Api.Helpers;

public class MediaUrlHelperTests
{
    [Fact]
    public void BuildMediaUrl_ReturnsCanonicalRelativeApiPath()
    {
        var id = Guid.Parse("11111111-2222-3333-4444-555555555555");

        var url = MediaUrlHelper.BuildMediaUrl(id);

        Assert.Equal("/api/media/11111111-2222-3333-4444-555555555555", url);
    }

    [Theory]
    [InlineData("/api/media/11111111-2222-3333-4444-555555555555")]
    [InlineData("https://agoraapp.azurewebsites.net/api/media/11111111-2222-3333-4444-555555555555")]
    [InlineData("http://localhost:5071/api/media/11111111-2222-3333-4444-555555555555")]
    public void TryExtractPublicId_AcceptsCanonicalAndApiHostedMediaUrls(string input)
    {
        var expected = Guid.Parse("11111111-2222-3333-4444-555555555555");

        var ok = MediaUrlHelper.TryExtractPublicId(input, out var extracted);

        Assert.True(ok);
        Assert.Equal(expected, extracted);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("https://example.org/image.jpg")]
    [InlineData("https://evil.example/prefix/api/media/11111111-2222-3333-4444-555555555555")]
    [InlineData("/api/media/../secret")]
    [InlineData("/api/media/11111111-2222-3333-4444-555555555555/extra")]
    [InlineData("/api/media/not-a-guid")]
    [InlineData("javascript:alert(1)")]
    [InlineData("/api/media/00000000-0000-0000-0000-000000000000")]
    public void TryExtractPublicId_RejectsArbitraryExternalTraversalOrEmptyUrls(string? input)
    {
        var ok = MediaUrlHelper.TryExtractPublicId(input, out var extracted);

        Assert.False(ok);
        Assert.Equal(Guid.Empty, extracted);
    }

    [Fact]
    public void NormalizeToCanonicalMediaUrl_ConvertsAbsoluteApiMediaUrlToRelativeCanonicalPath()
    {
        var raw = "https://agoraapp.azurewebsites.net/api/media/11111111-2222-3333-4444-555555555555";

        var normalized = MediaUrlHelper.NormalizeToCanonicalMediaUrl(raw);

        Assert.Equal("/api/media/11111111-2222-3333-4444-555555555555", normalized);
    }

    [Fact]
    public void NormalizeToCanonicalMediaUrl_LeavesNonMediaUrlUntouched()
    {
        var external = "https://github.com/agora/projeto";

        Assert.Equal(external, MediaUrlHelper.NormalizeToCanonicalMediaUrl(external));
    }

    [Theory]
    [InlineData("https://agorastoragefacens.blob.core.windows.net/projects/u1/cover--123.jpg", true)]
    [InlineData("http://localhost:5000/uploads/u1/project--123.pdf", true)]
    [InlineData("/uploads/u1/project--123.pdf", true)]
    [InlineData("/api/media/11111111-2222-3333-4444-555555555555", false)]
    [InlineData("https://github.com/agora/repo", false)]
    [InlineData(null, false)]
    public void IsLegacyStorageUrl_DetectsBlobAndLocalUploadsUrls(string? url, bool expected)
    {
        Assert.Equal(expected, MediaUrlHelper.IsLegacyStorageUrl(url));
    }

    [Fact]
    public void TryParseLegacyBlobLocation_ExtractsContainerAndStorageKeyFromAzureBlobUrl()
    {
        var url = "https://agorastoragefacens.blob.core.windows.net/projects/user%201/cover--abc.jpg";

        var ok = MediaUrlHelper.TryParseLegacyBlobLocation(url, "default-container", out var container, out var key);

        Assert.True(ok);
        Assert.Equal("projects", container);
        Assert.Equal("user 1/cover--abc.jpg", key);
    }

    [Fact]
    public void TryParseLegacyBlobLocation_ExtractsDefaultContainerAndStorageKeyFromLocalUploadsUrl()
    {
        var url = "http://localhost:5000/uploads/user-42/project--xyz.pdf";

        var ok = MediaUrlHelper.TryParseLegacyBlobLocation(url, "projects", out var container, out var key);

        Assert.True(ok);
        Assert.Equal("projects", container);
        Assert.Equal("user-42/project--xyz.pdf", key);
    }
}
