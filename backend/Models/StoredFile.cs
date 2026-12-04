using System.ComponentModel.DataAnnotations;

namespace Nexora.Api.Models;

public class StoredFile
{
    [Key]
    public int Id { get; set; }

    public Guid PublicId { get; set; } = Guid.NewGuid();

    [Required, MaxLength(500)]
    public string StorageKey { get; set; } = string.Empty;

    [Required, MaxLength(100)]
    public string ContainerName { get; set; } = string.Empty;

    [Required, MaxLength(40)]
    public string Kind { get; set; } = string.Empty;

    [Required, MaxLength(100)]
    public string ContentType { get; set; } = "application/octet-stream";

    [MaxLength(260)]
    public string OriginalFileName { get; set; } = string.Empty;

    public long SizeBytes { get; set; }

    [MaxLength(64)]
    public string Sha256 { get; set; } = string.Empty;

    [Required, MaxLength(450)]
    public string OwnerUserId { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [MaxLength(1000)]
    public string? LegacySourceUrl { get; set; }
}
