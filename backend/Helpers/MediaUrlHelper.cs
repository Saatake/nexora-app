using System.Diagnostics.CodeAnalysis;

namespace Nexora.Api.Helpers;

public static class MediaUrlHelper
{
    public const string MediaApiPrefix = "/api/media/";

    public static string BuildMediaUrl(Guid publicId) => $"{MediaApiPrefix}{publicId:D}";

    public static bool TryExtractPublicId(string? value, out Guid publicId)
    {
        publicId = Guid.Empty;
        if (string.IsNullOrWhiteSpace(value))
            return false;

        var trimmed = value.Trim();

        if (trimmed.StartsWith('/'))
        {
            if (trimmed.StartsWith("//", StringComparison.Ordinal) ||
                trimmed.Contains('?') ||
                trimmed.Contains('#') ||
                trimmed.Contains('\\'))
                return false;

            return TryParseApiMediaSegments(trimmed, out publicId);
        }

        if (!Uri.TryCreate(trimmed, UriKind.Absolute, out var uri))
            return false;

        if ((uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps) ||
            !string.IsNullOrEmpty(uri.UserInfo) ||
            !string.IsNullOrEmpty(uri.Query) ||
            !string.IsNullOrEmpty(uri.Fragment))
            return false;

        return TryParseApiMediaSegments(uri.AbsolutePath, out publicId);
    }

    [return: NotNullIfNotNull(nameof(value))]
    public static string? NormalizeToCanonicalMediaUrl(string? value)
    {
        if (value is null)
            return null;

        var trimmed = value.Trim();
        return TryExtractPublicId(trimmed, out var publicId)
            ? BuildMediaUrl(publicId)
            : trimmed;
    }

    public static bool IsLegacyStorageUrl(string? value) =>
        TryParseLegacyBlobLocation(value, "projects", out _, out _);

    public static bool TryParseLegacyBlobLocation(
        string? value,
        string defaultContainer,
        out string container,
        out string storageKey)
    {
        container = string.Empty;
        storageKey = string.Empty;

        if (string.IsNullOrWhiteSpace(value))
            return false;

        var trimmed = value.Trim();
        var fallbackContainer = string.IsNullOrWhiteSpace(defaultContainer) ? "projects" : defaultContainer.Trim();

        if (trimmed.StartsWith('/'))
        {
            if (trimmed.StartsWith("//", StringComparison.Ordinal) ||
                trimmed.Contains('?') ||
                trimmed.Contains('#') ||
                trimmed.Contains('\\'))
                return false;

            return TryExtractUploadsPath(trimmed, fallbackContainer, out container, out storageKey);
        }

        if (!Uri.TryCreate(trimmed, UriKind.Absolute, out var uri))
            return false;

        if ((uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps) ||
            !string.IsNullOrEmpty(uri.UserInfo))
            return false;

        if (uri.Host.EndsWith(".blob.core.windows.net", StringComparison.OrdinalIgnoreCase))
        {
            var segments = uri.AbsolutePath.Split('/', StringSplitOptions.RemoveEmptyEntries);
            if (segments.Length < 2)
                return false;

            var unescaped = segments.Select(Uri.UnescapeDataString).ToArray();
            if (unescaped.Any(s => string.IsNullOrWhiteSpace(s) || s is "." or ".."))
                return false;

            container = unescaped[0];
            storageKey = string.Join('/', unescaped.Skip(1));
            return true;
        }

        return TryExtractUploadsPath(uri.AbsolutePath, fallbackContainer, out container, out storageKey);
    }

    private static bool TryParseApiMediaSegments(string path, out Guid publicId)
    {
        publicId = Guid.Empty;
        var rawSegments = path.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (rawSegments.Length != 3)
            return false;

        if (!string.Equals(rawSegments[0], "api", StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(rawSegments[1], "media", StringComparison.OrdinalIgnoreCase))
            return false;

        var idSegment = rawSegments[2];
        if (idSegment.Contains('.') || !Guid.TryParseExact(idSegment, "D", out var parsed) || parsed == Guid.Empty)
            return false;

        publicId = parsed;
        return true;
    }

    private static bool TryExtractUploadsPath(
        string path,
        string fallbackContainer,
        out string container,
        out string storageKey)
    {
        container = string.Empty;
        storageKey = string.Empty;

        var segments = path.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (segments.Length < 3 || !string.Equals(segments[0], "uploads", StringComparison.OrdinalIgnoreCase))
            return false;

        var unescaped = segments.Skip(1).Select(Uri.UnescapeDataString).ToArray();
        if (unescaped.Any(s => string.IsNullOrWhiteSpace(s) || s is "." or ".."))
            return false;

        container = fallbackContainer;
        storageKey = string.Join('/', unescaped);
        return true;
    }
}
