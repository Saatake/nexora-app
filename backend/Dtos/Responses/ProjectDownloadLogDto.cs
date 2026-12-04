namespace Nexora.Api.Dtos.Responses;

public class ProjectDownloadLogDto
{
    public string VerificationCode { get; set; } = string.Empty;
    public string DownloaderName { get; set; } = string.Empty;
    public string DownloaderRole { get; set; } = string.Empty;
    public string? DownloaderCourse { get; set; }
    public string Action { get; set; } = string.Empty;
    public DateTime DownloadedAt { get; set; }
}
