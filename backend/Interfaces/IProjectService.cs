using Nexora.Api.Dtos.Requests;
using Nexora.Api.Dtos.Responses;
using Nexora.Api.Enums;
using Nexora.Api.Results;

namespace Nexora.Api.Interfaces;

public interface IProjectService
{
    Task<ProjectResponseDto> CreateProjectAsync(CreateProjectRequestDto model, string userId);
    Task<IEnumerable<ProjectResponseDto>> GetFeedAsync();
    Task<PagedResponseDto<ProjectResponseDto>> GetFeedAsync(string? search, ProjectCategory? category, ThematicArea? thematicArea, double? minGrade, string? sort, int page, int pageSize);
    Task<PagedResponseDto<ProjectResponseDto>> GetMyProjectsAsync(string userId, ProjectCategory? category, int page, int pageSize, string? viewerUserId = null);
    Task<PagedResponseDto<ProjectResponseDto>> GetCollaboratedProjectsAsync(string userId, int page, int pageSize);
    Task<ProjectResult> GetByIdAsync(int id, string? viewerUserId = null, bool viewerIsProfessor = false);
    Task<ProjectResult> UpdateAsync(int id, UpdateProjectRequestDto model, string userId);
    Task<ProjectResult> DeleteAsync(int id, string userId);
    Task<ProjectResult> IncrementViewAsync(int id, string? currentUserId = null);
    Task<ProjectResult> GetDownloadAsync(int id, string? currentUserId = null);
    Task<AiReviewResult> GenerateAiReviewAsync(int id);
}
