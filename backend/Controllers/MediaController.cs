using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nexora.Api.Data;
using Nexora.Api.Helpers;
using Nexora.Api.Interfaces;

namespace Nexora.Api.Controllers;

[Route("api/media")]
[ApiController]
public class MediaController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IStorageService _storageService;

    public MediaController(AppDbContext context, IStorageService storageService)
    {
        _context = context;
        _storageService = storageService;
    }

    [HttpGet("{publicId:guid}")]
    [AllowAnonymous]
    public async Task<IActionResult> GetMedia(Guid publicId, CancellationToken ct)
    {
        var stored = await _context.StoredFiles
            .AsNoTracking()
            .FirstOrDefaultAsync(sf => sf.PublicId == publicId, ct);

        if (stored is null)
            return NotFound();

        if (string.Equals(stored.Kind, "project", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(stored.ContentType, "application/pdf", StringComparison.OrdinalIgnoreCase))
        {
            return Forbid();
        }

        var canonicalUrl = MediaUrlHelper.BuildMediaUrl(publicId);
        var legacyUrl = stored.LegacySourceUrl;

        var linkedProjects = await _context.Projects
            .AsNoTracking()
            .Include(p => p.Collaborators)
            .Where(p =>
                p.ImageUrl == canonicalUrl ||
                (legacyUrl != null && p.ImageUrl == legacyUrl) ||
                p.ContentBlocks.Any(b => b.Url == canonicalUrl || (legacyUrl != null && b.Url == legacyUrl)))
            .Select(p => new
            {
                p.IsPrivate,
                p.UserId,
                CollaboratorIds = p.Collaborators.Select(c => c.UserId).ToList()
            })
            .ToListAsync(ct);

        var currentUserId = User?.FindFirstValue(ClaimTypes.NameIdentifier);
        bool isPrivateScoped;

        if (linkedProjects.Count > 0)
        {
            var hasPublicProject = linkedProjects.Any(p => !p.IsPrivate);
            if (!hasPublicProject)
            {
                var isAllowed = !string.IsNullOrWhiteSpace(currentUserId) && linkedProjects.Any(p =>
                    string.Equals(p.UserId, currentUserId, StringComparison.Ordinal) ||
                    p.CollaboratorIds.Contains(currentUserId, StringComparer.Ordinal));

                if (!isAllowed)
                    return NotFound();

                isPrivateScoped = true;
            }
            else
            {
                isPrivateScoped = false;
            }
        }
        else
        {
            var isProfilePhoto = await _context.Users
                .AsNoTracking()
                .AnyAsync(u => u.PhotoUrl == canonicalUrl || (legacyUrl != null && u.PhotoUrl == legacyUrl), ct);

            if (isProfilePhoto)
            {
                isPrivateScoped = false;
            }
            else
            {
                if (string.IsNullOrWhiteSpace(currentUserId) ||
                    !string.Equals(stored.OwnerUserId, currentUserId, StringComparison.Ordinal))
                {
                    return NotFound();
                }

                isPrivateScoped = true;
            }
        }

        var etagSeed = !string.IsNullOrWhiteSpace(stored.Sha256)
            ? stored.Sha256
            : $"{stored.PublicId:N}-{stored.SizeBytes}";
        var etag = $"\"{etagSeed}\"";

        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers.ETag = etag;
        Response.Headers.CacheControl = isPrivateScoped ? "private, no-store" : "public, max-age=86400";

        var ifNoneMatch = Request.Headers.IfNoneMatch.ToString();
        if (!string.IsNullOrWhiteSpace(ifNoneMatch) &&
            (string.Equals(ifNoneMatch.Trim(), etag, StringComparison.Ordinal) || ifNoneMatch.Trim() == "*"))
        {
            return StatusCode(StatusCodes.Status304NotModified);
        }

        var stream = await _storageService.OpenReadAsync(stored, ct);
        if (stream is null)
            return NotFound();

        return File(stream, stored.ContentType);
    }
}
