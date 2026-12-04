using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Nexora.Api.Models;

public class ProjectDownloadLog
{
    [Key]
    public int Id { get; set; }

    [Required, MaxLength(32)]
    public string VerificationCode { get; set; } = string.Empty;

    public int ProjectId { get; set; }

    [ForeignKey(nameof(ProjectId))]
    public Project? Project { get; set; }

    [Required, MaxLength(450)]
    public string DownloaderUserId { get; set; } = string.Empty;

    [ForeignKey(nameof(DownloaderUserId))]
    public ApplicationUser? DownloaderUser { get; set; }

    [Required, MaxLength(20)]
    public string Action { get; set; } = "Download";

    public DateTime DownloadedAt { get; set; } = DateTime.UtcNow;

    [Required, MaxLength(128)]
    public string WatermarkSignature { get; set; } = string.Empty;

    [MaxLength(64)]
    public string? IpAddressHash { get; set; }
}
