using Microsoft.EntityFrameworkCore;
using Nexora.Api.Data;
using Nexora.Api.Enums;
using Nexora.Api.Helpers;
using Nexora.Api.Models;

namespace Nexora.Api.Services;

public class LegacyMediaBackfillService
{
    private readonly AppDbContext _context;
    private readonly IConfiguration _configuration;

    public LegacyMediaBackfillService(AppDbContext context, IConfiguration configuration)
    {
        _context = context;
        _configuration = configuration;
    }

    public async Task<int> IndexLegacyMediaAsync(bool? rewriteColumns = null, CancellationToken ct = default)
    {
        var shouldRewrite = rewriteColumns ?? _configuration.GetValue<bool>("Storage:RewriteLegacyUrlsInDb");
        var defaultContainer = string.IsNullOrWhiteSpace(_configuration["Storage:ConnectionString"])
            ? (_configuration["Storage:Container"] ?? "local")
            : (_configuration["Storage:Container"] ?? "projects");

        var existingStoredFiles = await _context.StoredFiles
            .Where(sf => sf.LegacySourceUrl != null)
            .ToListAsync(ct);

        var existingByLegacy = existingStoredFiles
            .GroupBy(sf => sf.LegacySourceUrl!, StringComparer.Ordinal)
            .ToDictionary(g => g.Key, g => g.First(), StringComparer.Ordinal);

        var inserted = 0;
        var modifiedColumns = false;

        StoredFile? EnsureIndexed(string? rawUrl, string? ownerFallback, string kindHint)
        {
            if (string.IsNullOrWhiteSpace(rawUrl))
                return null;

            var trimmed = rawUrl.Trim();
            if (!MediaUrlHelper.TryParseLegacyBlobLocation(trimmed, defaultContainer, out var container, out var storageKey))
                return null;

            if (existingByLegacy.TryGetValue(trimmed, out var existing))
                return existing;

            var created = CreateStoredFileFromLegacy(trimmed, container, storageKey, ownerFallback, kindHint);
            existingByLegacy[trimmed] = created;
            _context.StoredFiles.Add(created);
            inserted++;
            return created;
        }

        var users = await _context.Users
            .Where(u => u.PhotoUrl != null && u.PhotoUrl != "")
            .ToListAsync(ct);

        foreach (var user in users)
        {
            var stored = EnsureIndexed(user.PhotoUrl, user.Id, "profile");
            if (shouldRewrite && stored is not null)
            {
                user.PhotoUrl = MediaUrlHelper.BuildMediaUrl(stored.PublicId);
                modifiedColumns = true;
            }
        }

        var projects = await _context.Projects
            .Where(p => (p.ImageUrl != null && p.ImageUrl != "") || p.FileUrl != "")
            .ToListAsync(ct);

        foreach (var project in projects)
        {
            if (!string.IsNullOrWhiteSpace(project.ImageUrl))
            {
                var storedCover = EnsureIndexed(project.ImageUrl, project.UserId, "cover");
                if (shouldRewrite && storedCover is not null)
                {
                    project.ImageUrl = MediaUrlHelper.BuildMediaUrl(storedCover.PublicId);
                    modifiedColumns = true;
                }
            }

            if (!string.IsNullOrWhiteSpace(project.FileUrl))
            {
                var storedPdf = EnsureIndexed(project.FileUrl, project.UserId, "project");
                if (shouldRewrite && storedPdf is not null)
                {
                    project.FileUrl = MediaUrlHelper.BuildMediaUrl(storedPdf.PublicId);
                    modifiedColumns = true;
                }
            }
        }

        var contentBlocks = await _context.ProjectContentBlocks
            .Include(b => b.Project)
            .Where(b =>
                (b.Type == ProjectContentBlockType.Image || b.Type == ProjectContentBlockType.Document) &&
                b.Url != null && b.Url != "")
            .ToListAsync(ct);

        foreach (var block in contentBlocks)
        {
            var kindHint = block.Type == ProjectContentBlockType.Document ? "project" : "project-content";
            var storedBlock = EnsureIndexed(block.Url, block.Project?.UserId, kindHint);
            if (shouldRewrite && storedBlock is not null)
            {
                block.Url = MediaUrlHelper.BuildMediaUrl(storedBlock.PublicId);
                modifiedColumns = true;
            }
        }

        if (inserted > 0 || modifiedColumns)
            await _context.SaveChangesAsync(ct);

        return inserted;
    }

    public static StoredFile CreateStoredFileFromLegacy(
        string legacyUrl,
        string containerName,
        string storageKey,
        string? ownerFallback,
        string? kindHint)
    {
        var segments = storageKey.Split('/', StringSplitOptions.RemoveEmptyEntries);
        var inferredOwner = segments.Length > 1 ? segments[0] : (ownerFallback ?? "unknown");
        var fileName = segments.Length > 0 ? segments[^1] : storageKey;

        var inferredKind = kindHint;
        if (string.IsNullOrWhiteSpace(inferredKind))
        {
            var separatorIndex = fileName.IndexOf("--", StringComparison.Ordinal);
            if (separatorIndex > 0)
                inferredKind = fileName[..separatorIndex];
        }

        var extension = Path.GetExtension(fileName);
        if (string.IsNullOrWhiteSpace(inferredKind))
            inferredKind = string.Equals(extension, ".pdf", StringComparison.OrdinalIgnoreCase) ? "project" : "project-content";

        return new StoredFile
        {
            PublicId = Guid.NewGuid(),
            StorageKey = storageKey,
            ContainerName = containerName,
            Kind = inferredKind,
            ContentType = StorageService.GetContentType(extension),
            OriginalFileName = fileName,
            SizeBytes = 0,
            Sha256 = string.Empty,
            OwnerUserId = string.IsNullOrWhiteSpace(inferredOwner) ? "unknown" : inferredOwner,
            CreatedAt = DateTime.UtcNow,
            LegacySourceUrl = legacyUrl
        };
    }
}
