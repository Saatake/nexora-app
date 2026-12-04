using Nexora.Api.Dtos.Requests;
using Nexora.Api.Enums;
using Nexora.Api.Services;

public class ProjectMediaValidationTests
{
    [Theory]
    [InlineData("/api/media/11111111-2222-3333-4444-555555555555")]
    [InlineData("https://agoraapp.azurewebsites.net/api/media/11111111-2222-3333-4444-555555555555")]
    [InlineData("http://localhost:5071/api/media/11111111-2222-3333-4444-555555555555")]
    public void Validate_AcceptsInternalMediaUrlsForImageAndDocumentBlocks(string url)
    {
        var blocks = new List<ProjectContentBlockRequestDto>
        {
            new() { Type = ProjectContentBlockType.Image, Url = url, SortOrder = 0 },
            new() { Type = ProjectContentBlockType.Document, Url = url, SortOrder = 1 }
        };

        var errors = ProjectContentBlockValidator.Validate(blocks);

        Assert.Empty(errors);
    }

    [Fact]
    public void Validate_LinkBlockStillRequiresHttpsAndRejectsRelativeMediaPath()
    {
        var blocks = new List<ProjectContentBlockRequestDto>
        {
            new() { Type = ProjectContentBlockType.Link, Url = "/api/media/11111111-2222-3333-4444-555555555555", SortOrder = 0 }
        };

        var errors = ProjectContentBlockValidator.Validate(blocks);

        Assert.NotEmpty(errors);
    }

    [Theory]
    [InlineData("javascript:alert(1)")]
    [InlineData("http://insecure.example/img.png")]
    [InlineData("/api/media/../bad")]
    public void Validate_RejectsUnsafeOrMalformedImageUrls(string url)
    {
        var blocks = new List<ProjectContentBlockRequestDto>
        {
            new() { Type = ProjectContentBlockType.Image, Url = url, SortOrder = 0 }
        };

        var errors = ProjectContentBlockValidator.Validate(blocks);

        Assert.NotEmpty(errors);
    }
}
