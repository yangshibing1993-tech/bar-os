using System;
using System.Collections.Generic;
using System.Web.Script.Serialization;

namespace BarOS
{
    public static class MediaProbe
    {
        [STAThread]
        public static void Main(string[] args)
        {
            try
            {
                MediaService service = new MediaService();
                if (args.Length > 0)
                {
                    Console.WriteLine(service.Command(args[0]).GetAwaiter().GetResult());
                    return;
                }
                Dictionary<string, object> media = service.Snapshot(true).GetAwaiter().GetResult();
                string cover = media.ContainsKey("cover") ? media["cover"] as string : null;
                media["coverBytes"] = cover == null ? 0 : cover.Length;
                media["coverPrefix"] = string.IsNullOrEmpty(cover) ? "" : cover.Substring(0, Math.Min(32, cover.Length));
                media.Remove("cover");
                Console.WriteLine(new JavaScriptSerializer().Serialize(media));
            }
            catch (Exception exception)
            {
                Console.Error.WriteLine(exception);
                Environment.ExitCode = 1;
            }
        }
    }
}
