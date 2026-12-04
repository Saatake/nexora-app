using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Nexora.Api.Enums;

namespace Nexora.Api.Models;

public class Project
{
    [Key]
    public int Id { get; set; }

    public Guid PublicId { get; set; } = Guid.NewGuid();

    [Required]
    public string Title { get; set; } = string.Empty;
    
    [Required]
    public string Description { get; set; } = string.Empty;

    [MaxLength(200)]
    public string? Summary { get; set; }

    [Required]
    public ThematicArea ThematicArea { get; set; }

    [MaxLength(500)]
    public string? Tags { get; set; }

    [MaxLength(120)]
    public string? Advisor { get; set; }

    [MaxLength(1000)]
    public string? TeamMembers { get; set; }
    
    public string GithubLink { get; set; } = string.Empty;
    
    public string FileUrl { get; set; } = string.Empty;

    [MaxLength(64)]
    public string? OriginalFileSha256 { get; set; }

    [MaxLength(260)]
    public string? OriginalFileName { get; set; }

    [Required]
    public ProjectCategory Category { get; set; }
    
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;


    public int ViewCount { get; set; } = 0;
    public int DownloadCount { get; set; } = 0;

    [MaxLength(500)]
    public string? ImageUrl { get; set; }

    [MaxLength(800)]
    public string? AuthorContribution { get; set; }

    [MaxLength(100)]
    public string? AuthorRole { get; set; }

    [Required]
    public string UserId { get; set; } = string.Empty;

    [ForeignKey("UserId")]
    public ApplicationUser? User { get; set; }

    public ICollection<Comment> Comments { get; set; } = new List<Comment>();
    public ICollection<Evaluation> Evaluations { get; set; } = new List<Evaluation>();
    public ICollection<ProjectCollaborator> Collaborators { get; set; } = new List<ProjectCollaborator>();
    public ICollection<ProjectBadge> Badges { get; set; } = new List<ProjectBadge>();
    public ICollection<ProjectContentBlock> ContentBlocks { get; set; } = new List<ProjectContentBlock>();
    public ICollection<ProjectDownloadLog> DownloadLogs { get; set; } = new List<ProjectDownloadLog>();

    // indica se o projeto é privado ou público
    public bool IsPrivate { get; set; } = false;
}
