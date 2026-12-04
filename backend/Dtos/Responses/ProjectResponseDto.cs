using Nexora.Api.Enums;

namespace Nexora.Api.Dtos.Responses;

public class ProjectResponseDto
{
    public int Id { get; set; }
    public Guid PublicId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string? Summary { get; set; }
    public ThematicArea ThematicArea { get; set; }
    public string ThematicAreaName { get; set; } = string.Empty;
    public string? Tags { get; set; }
    public string? Advisor { get; set; }
    public string? TeamMembers { get; set; }
    public string GithubLink { get; set; } = string.Empty;
    public string FileUrl { get; set; } = string.Empty;
    public bool HasFile { get; set; }
    public string? OriginalFileName { get; set; }
    public string? OriginalFileSha256 { get; set; }
    public string? ImageUrl { get; set; }
    public string? AuthorContribution { get; set; }
    public string? AuthorRole { get; set; }
    public string Category { get; set; } = string.Empty;
    public string AuthorId { get; set; } = string.Empty;
    public string AuthorName { get; set; } = string.Empty;
    public string AuthorRoleType { get; set; } = string.Empty;
    public string? AuthorPhotoUrl { get; set; }
    public int ViewCount { get; set; }
    public int DownloadCount { get; set; }
    public double? AverageGrade { get; set; }
    public double? CommunityAverage { get; set; }
    public int CommunityCount { get; set; }
    public double? ProfessorAverage { get; set; }
    public int ProfessorCount { get; set; }
    public DateTime CreatedAt { get; set; }
    public bool IsPrivate { get; set; }
    public List<string> SelectedTags { get; set; } = new();
    public List<ProjectContentBlockResponseDto> ContentBlocks { get; set; } = new();
    public List<CollaboratorDto> Collaborators { get; set; } = new();
    public List<ProjectBadgeDto> Badges { get; set; } = new();
}

public class ProjectBadgeDto
{
    public string Badge { get; set; } = string.Empty;
    public int Count { get; set; }
    public List<BadgeProfessorDto> Professors { get; set; } = new();
}

public class BadgeProfessorDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public DateTime AwardedAt { get; set; }
}
