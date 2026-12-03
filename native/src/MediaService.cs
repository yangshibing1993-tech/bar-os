using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Windows.Media.Control;
using Windows.Storage.Streams;

namespace BarOS
{
    // QQ Music is isolated by its SMTC source app id. No private QQ Music API,
    // credentials or global media keys are involved.
    public sealed class MediaService
    {
        private string _coverTrack;
        private string _coverData;
        private readonly HttpClient _http;
        private readonly JavaScriptSerializer _lyricJson = new JavaScriptSerializer();
        private readonly object _lyricGate = new object();
        private string _lyricKey;
        private string _lyricBody;
        private bool _lyricFetching;
        private DateTime _lyricRetryAt;

        public MediaService()
        {
            try
            {
                ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
                ServicePointManager.Expect100Continue = false;
            }
            catch { }
            _http = new HttpClient();
            _http.Timeout = TimeSpan.FromSeconds(12);
            _lyricJson.MaxJsonLength = 8 * 1024 * 1024;
        }

        private static string Text(string value) { return string.IsNullOrWhiteSpace(value) ? "" : value.Trim(); }

        private static GlobalSystemMediaTransportControlsSession FindSession(GlobalSystemMediaTransportControlsSessionManager manager)
        {
            return manager.GetSessions().FirstOrDefault(session =>
            {
                string id = session.SourceAppUserModelId ?? "";
                return id.IndexOf("qqmusic", StringComparison.OrdinalIgnoreCase) >= 0;
            });
        }

        private static double? Seconds(TimeSpan value)
        {
            double seconds = value.TotalSeconds;
            return double.IsNaN(seconds) || double.IsInfinity(seconds) || seconds < 0 ? (double?)null : seconds;
        }

        private static string EncodeCover(BitmapSource source, int edge, int quality)
        {
            int width = source.PixelWidth, height = source.PixelHeight;
            if (width <= 0 || height <= 0) return null;
            double scale = Math.Min(1.0, (double)edge / Math.Max(width, height));
            BitmapSource frame = source;
            if (scale < 1.0)
            {
                if (source.CanFreeze && !source.IsFrozen) source.Freeze();
                frame = new TransformedBitmap(source, new ScaleTransform(scale, scale));
            }
            JpegBitmapEncoder encoder = new JpegBitmapEncoder();
            encoder.QualityLevel = quality;
            encoder.Frames.Add(BitmapFrame.Create(frame));
            using (MemoryStream encoded = new MemoryStream())
            {
                encoder.Save(encoded);
                string data = "data:image/jpeg;base64," + Convert.ToBase64String(encoded.ToArray());
                if (data.Length >= 32 * 1024) return null;
                return data;
            }
        }

        private async Task<string> ReadCover(GlobalSystemMediaTransportControlsSessionMediaProperties properties, string trackKey)
        {
            if (trackKey != _coverTrack) { _coverTrack = trackKey; _coverData = null; }
            if (_coverData != null || properties.Thumbnail == null) return _coverData;
            try
            {
                using (IRandomAccessStreamWithContentType thumbnail = await properties.Thumbnail.OpenReadAsync().AsTask())
                using (Stream input = thumbnail.AsStreamForRead())
                using (MemoryStream output = new MemoryStream())
                {
                    await input.CopyToAsync(output);
                    if (output.Length == 0 || output.Length > 8 * 1024 * 1024) return null;
                    output.Position = 0;
                    BitmapDecoder decoder = BitmapDecoder.Create(output, BitmapCreateOptions.PreservePixelFormat, BitmapCacheOption.OnLoad);
                    if (decoder.Frames.Count == 0) return null;
                    BitmapFrame frame = decoder.Frames[0];
                    _coverData = EncodeCover(frame, 128, 75) ?? EncodeCover(frame, 96, 60);
                }
            }
            catch { _coverData = null; }
            return _coverData;
        }

        public async Task<System.Collections.Generic.Dictionary<string, object>> Snapshot(bool running)
        {
            var result = new System.Collections.Generic.Dictionary<string, object> {
                { "running", running }, { "connected", false }, { "playing", false },
                { "title", running ? "QQ 音乐" : "暂无播放" },
                { "artist", running ? "等待系统媒体会话" : "通过 Dock 启动 QQ 音乐" },
                { "album", running ? "在 QQ 音乐中播放歌曲后显示曲目信息" : "等待媒体会话" },
                { "source", running ? "OFFLINE · 未发现 QQ 音乐 SMTC 会话" : "OFFLINE · QQ 音乐未运行" }
            };
            try
            {
                GlobalSystemMediaTransportControlsSessionManager manager = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync().AsTask();
                GlobalSystemMediaTransportControlsSession session = FindSession(manager);
                if (session == null) return result;
                GlobalSystemMediaTransportControlsSessionMediaProperties properties = await session.TryGetMediaPropertiesAsync().AsTask();
                GlobalSystemMediaTransportControlsSessionPlaybackInfo playback = session.GetPlaybackInfo();
                GlobalSystemMediaTransportControlsSessionTimelineProperties timeline = session.GetTimelineProperties();
                string title = Text(properties.Title), artist = Text(properties.Artist), album = Text(properties.AlbumTitle);
                bool playing = playback != null && playback.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
                double? position = null, duration = null;
                bool seekable = false, canPlay = false, canPause = false, canPrevious = false, canNext = false;
                if (timeline != null)
                {
                    TimeSpan start = timeline.StartTime, end = timeline.EndTime, current = timeline.Position;
                    if (playing && timeline.LastUpdatedTime != default(DateTimeOffset))
                    {
                        TimeSpan elapsed = DateTimeOffset.Now - timeline.LastUpdatedTime;
                        if (elapsed > TimeSpan.Zero && elapsed < TimeSpan.FromMinutes(10)) current += elapsed;
                    }
                    if (current < start) current = start;
                    if (end > start && current > end) current = end;
                    position = Seconds(current - start);
                    duration = Seconds(end - start);
                    seekable = duration.HasValue && duration.Value > 0;
                }
                if (playback != null && playback.Controls != null)
                {
                    canPlay = playback.Controls.IsPlayEnabled;
                    canPause = playback.Controls.IsPauseEnabled;
                    canPrevious = playback.Controls.IsPreviousEnabled;
                    canNext = playback.Controls.IsNextEnabled;
                    seekable = seekable && playback.Controls.IsPlaybackPositionEnabled;
                }
                result["connected"] = true;
                result["playing"] = playing;
                result["title"] = string.IsNullOrEmpty(title) ? "QQ 音乐" : title;
                result["artist"] = string.IsNullOrEmpty(artist) ? "已连接 Windows SMTC" : artist;
                result["album"] = string.IsNullOrEmpty(album) ? "QQ 音乐正在播放" : album;
                result["position"] = position;
                result["duration"] = duration;
                result["seekable"] = seekable;
                result["canPlay"] = canPlay;
                result["canPause"] = canPause;
                result["canPrevious"] = canPrevious;
                result["canNext"] = canNext;
                result["sampledAt"] = DateTimeOffset.UtcNow.ToString("o");
                result["source"] = "LIVE · Windows SMTC · QQ 音乐";
                result["cover"] = await ReadCover(properties, title + "\n" + artist + "\n" + album);
                if (!string.IsNullOrEmpty(title)) AttachLyrics(result, title, artist, album, duration);
                return result;
            }
            catch (Exception exception)
            {
                result["source"] = "OFFLINE · SMTC 读取失败 · " + exception.GetType().Name;
                return result;
            }
        }

        // Returns null only when there is no QQ Music SMTC session, allowing the
        // caller to use its legacy window-message fallback.
        public async Task<string> Command(string command)
        {
            GlobalSystemMediaTransportControlsSessionManager manager = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync().AsTask();
            GlobalSystemMediaTransportControlsSession session = FindSession(manager);
            if (session == null) return null;
            bool ok;
            if (command.StartsWith("seek:", StringComparison.Ordinal))
            {
                double seconds;
                if (!double.TryParse(command.Substring(5), NumberStyles.Float, CultureInfo.InvariantCulture, out seconds)) return "播放进度参数无效";
                GlobalSystemMediaTransportControlsSessionPlaybackInfo seekPlayback = session.GetPlaybackInfo();
                if (seekPlayback != null && seekPlayback.Controls != null && !seekPlayback.Controls.IsPlaybackPositionEnabled) return "QQ 音乐当前版本未开放 SMTC 进度定位";
                GlobalSystemMediaTransportControlsSessionTimelineProperties timeline = session.GetTimelineProperties();
                if (timeline == null || timeline.EndTime <= timeline.StartTime) return "当前曲目没有可定位的时间轴";
                TimeSpan target = timeline.StartTime + TimeSpan.FromSeconds(Math.Max(0, seconds));
                if (timeline.MaxSeekTime > timeline.MinSeekTime)
                {
                    if (target < timeline.MinSeekTime) target = timeline.MinSeekTime;
                    if (target > timeline.MaxSeekTime) target = timeline.MaxSeekTime;
                }
                if (target < timeline.StartTime) target = timeline.StartTime;
                if (target > timeline.EndTime) target = timeline.EndTime;
                ok = await session.TryChangePlaybackPositionAsync(target.Ticks).AsTask();
                return ok ? "已定位到 " + TimeSpan.FromSeconds(Math.Max(0, seconds)).ToString(@"mm\:ss") : "QQ 音乐拒绝了进度定位";
            }
            if (command == "previous") ok = await session.TrySkipPreviousAsync().AsTask();
            else if (command == "next") ok = await session.TrySkipNextAsync().AsTask();
            else if (command == "play") ok = await session.TryPlayAsync().AsTask();
            else if (command == "pause") ok = await session.TryPauseAsync().AsTask();
            else
            {
                GlobalSystemMediaTransportControlsSessionPlaybackInfo playback = session.GetPlaybackInfo();
                ok = playback != null && playback.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing
                    ? await session.TryPauseAsync().AsTask() : await session.TryPlayAsync().AsTask();
            }
            string label = command == "previous" ? "上一首" : command == "next" ? "下一首" : "播放 / 暂停";
            return ok ? "SMTC · 已执行" + label : "QQ 音乐未接受" + label + "命令";
        }

        // Synced lyrics are not part of SMTC. Look them up once per track from
        // LRCLIB and attach the cached LRC on a later snapshot. A slow or failed
        // lookup must not delay playback state.
        private void AttachLyrics(Dictionary<string, object> result, string title, string artist, string album, double? duration)
        {
            string key = title + "\n" + artist + "\n" + album;
            lock (_lyricGate)
            {
                if (_lyricKey == key && _lyricBody != null)
                {
                    if (_lyricBody.Length > 0) result["lyrics"] = _lyricBody;
                    return;
                }
                if (_lyricKey == key && (_lyricFetching || DateTime.UtcNow < _lyricRetryAt)) return;
                _lyricKey = key;
                _lyricBody = null;
                _lyricFetching = true;
                _lyricRetryAt = DateTime.MinValue;
            }
            FetchSyncedLyrics(title, artist, album, duration).ContinueWith(delegate (Task<string> task)
            {
                bool failed = task.IsFaulted || task.IsCanceled;
                if (failed && task.Exception != null) task.Exception.Handle(delegate { return true; });
                string body = failed ? "" : task.Result;
                lock (_lyricGate)
                {
                    if (_lyricKey != key) return;
                    _lyricFetching = false;
                    if (failed)
                    {
                        _lyricBody = null;
                        _lyricRetryAt = DateTime.UtcNow.AddSeconds(45);
                    }
                    else _lyricBody = body ?? "";
                }
            }, TaskScheduler.Default);
        }

        private static string PrimaryArtist(string artist)
        {
            if (string.IsNullOrWhiteSpace(artist)) return "";
            string[] parts = artist.Split(new char[] { '/', '、', '&', ',', '，' }, StringSplitOptions.RemoveEmptyEntries);
            return parts.Length == 0 ? artist.Trim() : parts[0].Trim();
        }

        private async Task<string> GetText(string url, string userAgent, string referer, int seconds)
        {
            using (CancellationTokenSource cancel = new CancellationTokenSource(TimeSpan.FromSeconds(seconds)))
            using (HttpRequestMessage request = new HttpRequestMessage(HttpMethod.Get, url))
            {
                request.Headers.TryAddWithoutValidation("User-Agent", userAgent);
                if (!string.IsNullOrEmpty(referer)) request.Headers.Referrer = new Uri(referer);
                using (HttpResponseMessage response = await _http.SendAsync(request, cancel.Token).ConfigureAwait(false))
                {
                    if (response.StatusCode == HttpStatusCode.NotFound) return "";
                    response.EnsureSuccessStatusCode();
                    return await response.Content.ReadAsStringAsync().ConfigureAwait(false);
                }
            }
        }

        private static bool HasCjk(string value)
        {
            if (string.IsNullOrEmpty(value)) return false;
            for (int i = 0; i < value.Length; i++)
            {
                char c = value[i];
                if (c >= 0x2E80 && c <= 0x9FFF) return true;
            }
            return false;
        }

        private async Task<string> FetchSyncedLyrics(string title, string artist, string album, double? duration)
        {
            if (!HasCjk(title) && !HasCjk(artist))
            {
                try
                {
                    string synced = await FetchLrclib(title, artist, album, duration).ConfigureAwait(false);
                    if (!string.IsNullOrEmpty(synced)) return synced;
                }
                catch { }
            }
            return await FetchNetease(title, artist, duration).ConfigureAwait(false);
        }

        private async Task<string> FetchLrclib(string title, string artist, string album, double? duration)
        {
            string url = "https://lrclib.net/api/search?track_name=" + Uri.EscapeDataString(title) + "&artist_name=" + Uri.EscapeDataString(PrimaryArtist(artist));
            string body = await GetText(url, "BAROS/1.0", "", 4).ConfigureAwait(false);
            if (string.IsNullOrEmpty(body)) return "";
            object[] rows = Items(_lyricJson.DeserializeObject(body));
            return PickSynced(rows, album, duration);
        }

        // LRCLIB rarely has current Chinese releases. The public NetEase lyric
        // endpoint returns plain LRC and does not touch QQ Music's own protocol.
        private async Task<string> FetchNetease(string title, string artist, double? duration)
        {
            string primary = PrimaryArtist(artist);
            string query = string.IsNullOrEmpty(primary) ? title : title + " " + primary;
            string searchUrl = "https://music.163.com/api/search/get/web?s=" + Uri.EscapeDataString(query) + "&type=1&offset=0&limit=8";
            string body = await GetText(searchUrl, "Mozilla/5.0", "https://music.163.com/", 8).ConfigureAwait(false);
            if (string.IsNullOrEmpty(body)) return "";
            Dictionary<string, object> root = Map(_lyricJson.DeserializeObject(body));
            Dictionary<string, object> result = Map(Field(root, "result"));
            long id = PickNeteaseId(Items(Field(result, "songs")), title, duration);
            if (id <= 0) return "";
            string lyricUrl = "https://music.163.com/api/song/lyric?id=" + id.ToString(CultureInfo.InvariantCulture) + "&lv=1&tv=-1";
            string lyricBody = await GetText(lyricUrl, "Mozilla/5.0", "https://music.163.com/", 8).ConfigureAwait(false);
            if (string.IsNullOrEmpty(lyricBody)) return "";
            Dictionary<string, object> lyricRoot = Map(_lyricJson.DeserializeObject(lyricBody));
            Dictionary<string, object> lrc = Map(Field(lyricRoot, "lrc"));
            object text = Field(lrc, "lyric");
            return text == null ? "" : Convert.ToString(text).Trim();
        }

        private static Dictionary<string, object> Map(object value) { return value as Dictionary<string, object>; }

        private static object Field(Dictionary<string, object> row, string key)
        {
            if (row == null || !row.ContainsKey(key)) return null;
            return row[key];
        }

        private static object[] Items(object value)
        {
            object[] array = value as object[];
            if (array != null) return array;
            System.Collections.ArrayList list = value as System.Collections.ArrayList;
            return list == null ? new object[0] : list.ToArray();
        }

        private static long PickNeteaseId(object[] songs, string title, double? duration)
        {
            long bestId = 0;
            double bestDelta = double.MaxValue;
            bool haveDuration = duration.HasValue && duration.Value > 0;
            for (int i = 0; i < songs.Length; i++)
            {
                Dictionary<string, object> row = songs[i] as Dictionary<string, object>;
                string name = Convert.ToString(Field(row, "name") ?? "").Trim();
                if (!string.Equals(name, title, StringComparison.OrdinalIgnoreCase)) continue;
                long id;
                if (!long.TryParse(Convert.ToString(Field(row, "id"), CultureInfo.InvariantCulture), NumberStyles.Integer, CultureInfo.InvariantCulture, out id) || id <= 0) continue;
                double delta = 0;
                if (haveDuration)
                {
                    double raw;
                    if (!double.TryParse(Convert.ToString(Field(row, "duration"), CultureInfo.InvariantCulture), NumberStyles.Float, CultureInfo.InvariantCulture, out raw)) continue;
                    double seconds = raw > 1000 ? raw / 1000.0 : raw;
                    delta = Math.Abs(seconds - duration.Value);
                    if (delta > 8) continue;
                }
                if (bestId == 0 || delta < bestDelta)
                {
                    bestId = id;
                    bestDelta = delta;
                }
            }
            return bestId;
        }

        private static string PickSynced(object[] rows, string album, double? duration)
        {
            string best = null;
            double bestDelta = double.MaxValue;
            bool haveDuration = duration.HasValue && duration.Value > 0;
            string wantedAlbum = string.IsNullOrWhiteSpace(album) ? "" : album.Trim();
            for (int i = 0; i < rows.Length; i++)
            {
                Dictionary<string, object> row = rows[i] as Dictionary<string, object>;
                if (row == null || !row.ContainsKey("syncedLyrics") || row["syncedLyrics"] == null) continue;
                string synced = Convert.ToString(row["syncedLyrics"]).Trim();
                if (synced.Length == 0) continue;
                double delta = 0;
                if (haveDuration)
                {
                    if (!row.ContainsKey("duration") || row["duration"] == null) continue;
                    double rowDuration;
                    if (!double.TryParse(Convert.ToString(row["duration"], CultureInfo.InvariantCulture), NumberStyles.Float, CultureInfo.InvariantCulture, out rowDuration)) continue;
                    delta = Math.Abs(rowDuration - duration.Value);
                    if (delta > 15) continue;
                }
                bool albumMatch = wantedAlbum.Length > 0 && row.ContainsKey("albumName") && row["albumName"] != null && string.Equals(Convert.ToString(row["albumName"]).Trim(), wantedAlbum, StringComparison.OrdinalIgnoreCase);
                if (best == null || delta < bestDelta - 0.01 || (Math.Abs(delta - bestDelta) < 0.5 && albumMatch))
                {
                    best = synced;
                    bestDelta = delta;
                }
            }
            return best ?? "";
        }
    }
}
