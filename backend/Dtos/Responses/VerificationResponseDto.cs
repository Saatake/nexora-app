namespace Nexora.Api.Dtos.Responses;

public class VerificationResponseDto
{
    public string Status { get; set; } = "NotFound";
    public string Message { get; set; } = string.Empty;
    public bool IsAuthentic { get; set; }
    public bool IsTampered { get; set; }
    public string? WatermarkSource { get; set; }
    public string? VerificationCode { get; set; }
    public string? FileSha256 { get; set; }
    public VerificationProjectDto? Project { get; set; }
    public VerificationDownloaderDto? Downloader { get; set; }
}

public class VerificationProjectDto
{
    public Guid PublicId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string AuthorName { get; set; } = string.Empty;
    public string? AuthorCourse { get; set; }
    public string? Advisor { get; set; }
    public string Category { get; set; } = string.Empty;
    public DateTime PublishedAt { get; set; }
    public string? OriginalFileSha256 { get; set; }
    public string? OriginalFileName { get; set; }
}

public class VerificationDownloaderDto
{
    public string Name { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public string? Course { get; set; }
    public string Action { get; set; } = string.Empty;
    public DateTime DownloadedAt { get; set; }
}
