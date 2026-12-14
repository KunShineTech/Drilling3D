using System.Collections.Concurrent;
using System.Threading.Channels;
using System.Text.Json;
using Microsoft.Extensions.FileProviders;

var web = WebApplication.CreateBuilder(args);
web.WebHost.ConfigureKestrel(k=>k.Limits.MaxRequestBodySize=4096);
web.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.Warning);
var app = web.Build();
var root = new PhysicalFileProvider(Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath,"..","dist")));
var streams = new ConcurrentDictionary<Guid,Channel<string>>();
var sync = new object();
long last = 0;
app.Use(async (ctx,next)=>{
    var req=ctx.Request;
    if(req.Host.Host!="127.0.0.1" || (req.Headers.TryGetValue("Origin",out var origin)
        && origin!="http://127.0.0.1:5188" && origin!="http://127.0.0.1:5173")){
        ctx.Response.StatusCode=403;
        return;
    }
    await next();
});
app.UseDefaultFiles(new DefaultFilesOptions{FileProvider=root});
var types=new Microsoft.AspNetCore.StaticFiles.FileExtensionContentTypeProvider();
types.Mappings[".glb"]="model/gltf-binary";
app.UseStaticFiles(new StaticFileOptions{FileProvider=root,ContentTypeProvider=types});
app.MapGet("/api/status",()=>new {well="16A",clients=streams.Count,last=Interlocked.Read(ref last)});
app.MapPost("/api/telemetry",(Sample s)=>{
    var now=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    if(s.Well!="16A" || s.Md is not (>=0 and <=3339.084) || s.Ts<now-60000 || s.Ts>now+2000
        || new[]{s.Rop,s.Wob,s.Rpm,s.Flow,s.Pressure,s.Torque}.Any(x=>x==null||Math.Abs(x.Value)>100000))
        return Results.BadRequest("Check well, timestamp (Unix ms), MD and all six SI channels.");
    var line=JsonSerializer.Serialize(s,JsonSerializerOptions.Web);
    lock(sync){
        if(s.Ts<=last)return Results.Conflict();
        last=s.Ts;
        foreach(var q in streams.Values)q.Writer.TryWrite(line);
    }
    return Results.Ok();
});
app.MapGet("/api/events",async (HttpContext ctx,CancellationToken stop)=>{
    var id=Guid.NewGuid();
    var queue=Channel.CreateBounded<string>(new BoundedChannelOptions(8){
        SingleReader=true, FullMode=BoundedChannelFullMode.DropOldest});
    streams[id]=queue;
    ctx.Response.ContentType="text/event-stream";
    ctx.Response.Headers.CacheControl="no-store";
    try{
        await ctx.Response.WriteAsync("retry: 2000\n\n",stop);
        await ctx.Response.Body.FlushAsync(stop);
        await foreach(var msg in queue.Reader.ReadAllAsync(stop)){
            await ctx.Response.WriteAsync("data: "+msg+"\n\n",stop);
            await ctx.Response.Body.FlushAsync(stop);
        }
    }catch(OperationCanceledException){}finally{streams.TryRemove(id,out _);}
});
app.Run("http://127.0.0.1:5188");
record Sample(string Well,long Ts,double? Md,double? Rop,double? Wob,double? Rpm,double? Flow,double? Pressure,double? Torque,bool? OnBottom);
