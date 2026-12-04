using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Nexora.Api.Services;

namespace Nexora.Api.Filters;

public class MediaUrlMaskingActionFilter : IAsyncResultFilter
{
    private readonly IMediaUrlMaskingService _maskingService;

    public MediaUrlMaskingActionFilter(IMediaUrlMaskingService maskingService)
    {
        _maskingService = maskingService;
    }

    public async Task OnResultExecutionAsync(ResultExecutingContext context, ResultExecutionDelegate next)
    {
        if (context.Result is ObjectResult objectResult &&
            objectResult.Value is not null &&
            objectResult.Value is not ProblemDetails)
        {
            objectResult.Value = await _maskingService.MaskObjectAsync(objectResult.Value, context.HttpContext.RequestAborted);
        }

        await next();
    }
}
