using System.Collections;
using System.Collections.Concurrent;
using System.Reflection;
using Microsoft.EntityFrameworkCore;
using Nexora.Api.Data;
using Nexora.Api.Helpers;
using Nexora.Api.Models;

namespace Nexora.Api.Services;

public interface IMediaUrlMaskingService
{
    Task<object?> MaskObjectAsync(object? value, CancellationToken ct = default);
}

public class MediaUrlMaskingService : IMediaUrlMaskingService
{
    private static readonly ConcurrentDictionary<Type, PropertyInfo[]> WritablePropertiesCache = new();
    private static readonly ConcurrentDictionary<Type, PropertyInfo[]> ReadablePropertiesCache = new();

    private readonly AppDbContext _context;
    private readonly IConfiguration _configuration;

    public MediaUrlMaskingService(AppDbContext context, IConfiguration configuration)
    {
        _context = context;
        _configuration = configuration;
    }

    public async Task<object?> MaskObjectAsync(object? value, CancellationToken ct = default)
    {
        if (value is null)
            return null;

        value = MaterializeIfLazyEnumerable(value);

        var stringTargets = new List<(object Target, PropertyInfo Property, string RawUrl)>();
        var listTargets = new List<(IList List, int Index, string RawUrl)>();
        var visited = new HashSet<object>(ReferenceEqualityComparer.Instance);

        CollectLegacyUrls(value, visited, stringTargets, listTargets);

        if (stringTargets.Count == 0 && listTargets.Count == 0)
            return value;

        var legacyUrls = stringTargets.Select(t => t.RawUrl)
            .Concat(listTargets.Select(t => t.RawUrl))
            .Distinct(StringComparer.Ordinal)
            .ToList();

        var existingRows = await _context.StoredFiles
            .AsNoTracking()
            .Where(sf => sf.LegacySourceUrl != null && legacyUrls.Contains(sf.LegacySourceUrl))
            .Select(sf => new { sf.LegacySourceUrl, sf.PublicId })
            .ToListAsync(ct);

        var existingMap = existingRows
            .GroupBy(row => row.LegacySourceUrl!, StringComparer.Ordinal)
            .ToDictionary(g => g.Key, g => g.First().PublicId, StringComparer.Ordinal);

        var defaultContainer = string.IsNullOrWhiteSpace(_configuration["Storage:ConnectionString"])
            ? (_configuration["Storage:Container"] ?? "local")
            : (_configuration["Storage:Container"] ?? "projects");

        var createdFiles = new List<StoredFile>();
        foreach (var rawUrl in legacyUrls)
        {
            if (existingMap.ContainsKey(rawUrl))
                continue;

            if (!MediaUrlHelper.TryParseLegacyBlobLocation(rawUrl, defaultContainer, out var container, out var storageKey))
                continue;

            var created = LegacyMediaBackfillService.CreateStoredFileFromLegacy(
                rawUrl, container, storageKey, ownerFallback: null, kindHint: null);

            createdFiles.Add(created);
            existingMap[rawUrl] = created.PublicId;
        }

        if (createdFiles.Count > 0)
        {
            _context.StoredFiles.AddRange(createdFiles);
            await _context.SaveChangesAsync(ct);
        }

        foreach (var (target, prop, rawUrl) in stringTargets)
        {
            if (existingMap.TryGetValue(rawUrl, out var publicId))
                prop.SetValue(target, MediaUrlHelper.BuildMediaUrl(publicId));
        }

        foreach (var (list, index, rawUrl) in listTargets)
        {
            if (existingMap.TryGetValue(rawUrl, out var publicId))
                list[index] = MediaUrlHelper.BuildMediaUrl(publicId);
        }

        return value;
    }

    private static void CollectLegacyUrls(
        object? current,
        HashSet<object> visited,
        List<(object Target, PropertyInfo Property, string RawUrl)> stringTargets,
        List<(IList List, int Index, string RawUrl)> listTargets)
    {
        if (current is null)
            return;

        var type = current.GetType();
        if (type.IsPrimitive || type.IsEnum || current is string or decimal or DateTime or DateTimeOffset or Guid or TimeSpan or byte[])
            return;

        if (!type.IsValueType && !visited.Add(current))
            return;

        if (current is IDictionary dictionary)
        {
            foreach (DictionaryEntry entry in dictionary)
                CollectLegacyUrls(entry.Value, visited, stringTargets, listTargets);
            return;
        }

        if (current is IEnumerable enumerable)
        {
            if (current is IList list && !list.IsReadOnly)
            {
                for (var i = 0; i < list.Count; i++)
                {
                    var item = list[i];
                    if (item is string strItem)
                    {
                        var trimmed = strItem.Trim();
                        if (MediaUrlHelper.IsLegacyStorageUrl(trimmed))
                            listTargets.Add((list, i, trimmed));
                    }
                    else
                    {
                        CollectLegacyUrls(item, visited, stringTargets, listTargets);
                    }
                }
                return;
            }

            foreach (var item in enumerable)
                CollectLegacyUrls(item, visited, stringTargets, listTargets);
            return;
        }

        var ns = type.Namespace;
        var isAnonymous = ns is null &&
            type.IsDefined(typeof(System.Runtime.CompilerServices.CompilerGeneratedAttribute), inherit: false);
        if (!isAnonymous && (ns is null || !ns.StartsWith("Nexora.", StringComparison.Ordinal)))
            return;

        foreach (var prop in GetWritableStringAndRefProperties(type))
        {
            var val = prop.GetValue(current);
            if (val is string strVal)
            {
                var trimmed = strVal.Trim();
                if (MediaUrlHelper.IsLegacyStorageUrl(trimmed))
                    stringTargets.Add((current, prop, trimmed));
            }
        }

        foreach (var prop in GetReadableNestedProperties(type))
        {
            var val = prop.GetValue(current);
            if (val is null)
                continue;

            if (val is IEnumerable && val is not string && val is not ICollection && val is not IDictionary && prop.CanWrite)
            {
                var materialized = MaterializeIfLazyEnumerable(val);
                if (prop.PropertyType.IsInstanceOfType(materialized))
                {
                    prop.SetValue(current, materialized);
                    val = materialized;
                }
            }

            CollectLegacyUrls(val, visited, stringTargets, listTargets);
        }
    }

    private static object MaterializeIfLazyEnumerable(object value)
    {
        if (value is not IEnumerable enumerable || value is string || value is ICollection || value is IDictionary)
            return value;

        var genericEnumerables = value.GetType()
            .GetInterfaces()
            .Where(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IEnumerable<>))
            .ToList();

        if (genericEnumerables.Count == 1)
        {
            var elemType = genericEnumerables[0].GetGenericArguments()[0];
            var listType = typeof(List<>).MakeGenericType(elemType);
            return Activator.CreateInstance(listType, enumerable)!;
        }

        return enumerable.Cast<object?>().ToList();
    }

    private static PropertyInfo[] GetWritableStringAndRefProperties(Type type) =>
        WritablePropertiesCache.GetOrAdd(type, static t =>
            t.GetProperties(BindingFlags.Public | BindingFlags.Instance)
                .Where(p => p.CanRead && p.CanWrite && p.GetIndexParameters().Length == 0 && p.PropertyType == typeof(string))
                .ToArray());

    private static PropertyInfo[] GetReadableNestedProperties(Type type) =>
        ReadablePropertiesCache.GetOrAdd(type, static t =>
            t.GetProperties(BindingFlags.Public | BindingFlags.Instance)
                .Where(p => p.CanRead && p.GetIndexParameters().Length == 0 &&
                            p.PropertyType != typeof(string) &&
                            !p.PropertyType.IsPrimitive &&
                            !p.PropertyType.IsEnum)
                .ToArray());
}
