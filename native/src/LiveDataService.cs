using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace BarOS
{
    // Native counterpart of the Vite weather/usage bridges. Credentials stay in
    // environment variables and are never written to content, logs or messages.
    public sealed class LiveDataService : IDisposable
    {
        // UseCookies must stay off: with the default cookie container the handler
        // silently drops a manually added Cookie header, which breaks Cursor auth.
        private readonly HttpClient _http = new HttpClient(new HttpClientHandler { UseCookies = false });
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer();
        private readonly string _contentDirectory;
        private readonly Dictionary<string, double> _stockPrevClose = new Dictionary<string, double>();
        private string _stockCacheKey;
        private List<Dictionary<string, object>> _stockCacheItems;
        private DateTime _stockCacheAt;
        private readonly Dictionary<string, string> _minuteCache = new Dictionary<string, string>();
        private readonly Dictionary<string, DateTime> _minuteCacheAt = new Dictionary<string, DateTime>();
        // Live quota fields are refreshed inside the shell so the card no longer
        // depends on an external scheduler writing agent-usage.json.
        private static readonly TimeSpan UsageMaxAge = TimeSpan.FromMinutes(5);
        private readonly SemaphoreSlim _usageGate = new SemaphoreSlim(1, 1);
        private readonly Dictionary<string, DateTime> _usageAttemptAt = new Dictionary<string, DateTime>();

        public LiveDataService(string contentDirectory)
        {
            _contentDirectory = contentDirectory;
            _http.Timeout = TimeSpan.FromSeconds(12);
            _http.DefaultRequestHeaders.UserAgent.ParseAdd("BAROS/1.0");
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
        }

        private static Dictionary<string, object> Obj(object value) { return value as Dictionary<string, object>; }
        private static object[] List(object value) { return value as object[]; }
        private static object Get(object value, string key)
        {
            Dictionary<string, object> obj = Obj(value);
            object result;
            return obj != null && obj.TryGetValue(key, out result) ? result : null;
        }
        private static double? Number(object value)
        {
            if (value == null) return null;
            double parsed;
            return double.TryParse(Convert.ToString(value, CultureInfo.InvariantCulture), NumberStyles.Float, CultureInfo.InvariantCulture, out parsed) ? parsed : (double?)null;
        }
        private static string Text(object value) { return value == null ? "" : Convert.ToString(value, CultureInfo.InvariantCulture); }
        private static void Set(Dictionary<string, object> target, string key, object value) { target[key] = value; }
        private static string Money(object cents, object currency)
        {
            double? value = Number(cents);
            if (!value.HasValue) return "--";
            return (Text(currency).ToUpperInvariant() == "USD" ? "$" : "¥") + (value.Value / 100).ToString("0.00", CultureInfo.InvariantCulture);
        }
        private static string PercentText(double? value)
        {
            return value.HasValue ? value.Value.ToString("0.0", CultureInfo.InvariantCulture) + "%" : "--";
        }
        private static string ResetLabel(object value)
        {
            DateTimeOffset time;
            return DateTimeOffset.TryParse(Text(value), CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out time) ? time.ToLocalTime().ToString("HH:mm") + " 重置" : "滚动重置";
        }

        private async Task<Dictionary<string, object>> Request(string url, string bearer, string userAgent, string cookie)
        {
            using (HttpRequestMessage request = new HttpRequestMessage(HttpMethod.Get, url))
            {
                if (!string.IsNullOrEmpty(bearer)) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearer);
                if (!string.IsNullOrEmpty(userAgent)) request.Headers.UserAgent.ParseAdd(userAgent);
                if (!string.IsNullOrEmpty(cookie)) request.Headers.TryAddWithoutValidation("Cookie", cookie);
                using (HttpResponseMessage response = await _http.SendAsync(request).ConfigureAwait(false))
                {
                    response.EnsureSuccessStatusCode();
                    string body = await response.Content.ReadAsStringAsync().ConfigureAwait(false);
                    return Obj(_json.DeserializeObject(body)) ?? new Dictionary<string, object>();
                }
            }
        }

        private Dictionary<string, object> BaseAgent(Dictionary<string, object> payload, string id)
        {
            Dictionary<string, object> agents = Obj(Get(payload, "agents"));
            Dictionary<string, object> source = agents == null ? null : Obj(Get(agents, id));
            Dictionary<string, object> result = source == null ? new Dictionary<string, object>() : new Dictionary<string, object>(source);
            Set(result, "connected", false);
            Set(result, "configured", false);
            Set(result, "error", false);
            Set(result, "used", null);
            Set(result, "quotaDisplay", "--");
            Set(result, "reset", "--");
            Set(result, "tokens", "--");
            Set(result, "cost", "--");
            Set(result, "secondaryLabel", "实时用量");
            Set(result, "secondaryValue", "--");
            Set(result, "input", "--");
            Set(result, "output", "--");
            Set(result, "costNote", "接口未提供今日费用");
            return result;
        }

        private async Task<Dictionary<string, object>> Kimi(Dictionary<string, object> agent)
        {
            string key = Environment.GetEnvironmentVariable("KIMI_API_KEY");
            if (string.IsNullOrWhiteSpace(key)) { Set(agent, "source", "未配置 KIMI_API_KEY · 项目仍来自本机会话"); return agent; }
            Set(agent, "configured", true);
            try
            {
                Dictionary<string, object> data = await Request("https://api.kimi.com/coding/v1/usages", key, "KimiCLI/1.6", null);
                object usages = Get(data, "usages"), five = Get(usages, "limit_5h"), seven = Get(usages, "limit_7d");
                double? used5 = Number(Get(five, "used_ratio")), used7 = Number(Get(seven, "used_ratio"));
                object wallet = Get(data, "booster_wallet"), monthly = Get(wallet, "monthlyUsed");
                Set(agent, "connected", true);
                Set(agent, "plan", "Kimi Code · 实时额度");
                Set(agent, "quotaLabel", "5 小时额度已用");
                Set(agent, "used", used5.HasValue ? (object)(Math.Round(used5.Value * 1000) / 10) : null);
                Set(agent, "quotaDisplay", null);
                Set(agent, "reset", ResetLabel(Get(five, "reset_time")));
                Set(agent, "secondaryLabel", "7 天额度 / 本月加量费用");
                Set(agent, "secondaryValue", (used7.HasValue ? (Math.Round(used7.Value * 1000) / 10).ToString("0.#", CultureInfo.InvariantCulture) + "%" : "--") + " / " + Money(Get(monthly, "priceInCents"), Get(monthly, "currency")));
                Set(agent, "costNote", "官方接口未提供今日 Token 与今日费用");
                Set(agent, "source", "LIVE · Kimi Coding usages · 项目来自本机会话");
                Set(agent, "usageUpdatedAt", DateTimeOffset.Now.ToString("o"));
            }
            catch { Set(agent, "error", true); Set(agent, "source", "Kimi 实时额度接口暂不可用"); }
            return agent;
        }

        private async Task<Dictionary<string, object>> Cursor(Dictionary<string, object> agent)
        {
            string token = Environment.GetEnvironmentVariable("CURSOR_USAGE_SESSION_TOKEN");
            if (string.IsNullOrWhiteSpace(token)) { Set(agent, "source", "未配置 Cursor 会话凭据 · 本地凭据已加密，不读取"); return agent; }
            Set(agent, "configured", true);
            try
            {
                Dictionary<string, object> data = await Request("https://cursor.com/api/usage-summary", token, null, "WorkosCursorSessionToken=" + token);
                object individual = Get(data, "individualUsage"), usage = Get(data, "usage"), plan = Get(individual, "plan") ?? Get(usage, "plan");
                double? used = Number(Get(plan, "used")), limit = Number(Get(plan, "limit")), percent = Number(Get(plan, "usedPercent"));
                double? autoPercent = Number(Get(plan, "autoPercentUsed")), apiPercent = Number(Get(plan, "apiPercentUsed")), totalPercent = Number(Get(plan, "totalPercentUsed"));
                double? ratio = autoPercent ?? totalPercent ?? (used.HasValue && limit.HasValue && limit.Value > 0 ? used.Value / limit.Value * 100 : percent);
                Set(agent, "connected", true);
                Set(agent, "plan", "Cursor · " + (string.IsNullOrEmpty(Text(Get(data, "membershipType"))) ? "实时额度" : Text(Get(data, "membershipType"))));
                Set(agent, "quotaLabel", "本周期 Auto 额度已用");
                Set(agent, "used", ratio.HasValue ? (object)Math.Max(0, Math.Min(100, Math.Round(ratio.Value * 10) / 10)) : null);
                Set(agent, "quotaDisplay", null);
                Set(agent, "reset", "以 Cursor 账单周期为准");
                Set(agent, "secondaryLabel", "Auto / API / 合计");
                Set(agent, "secondaryValue",
                    autoPercent == null && apiPercent == null && totalPercent == null
                        ? (used.HasValue && limit.HasValue ? Text(Get(plan, "used")) + " / " + Text(Get(plan, "limit")) : "--")
                        : PercentText(autoPercent) + " / " + PercentText(apiPercent) + " / " + PercentText(totalPercent));
                Set(agent, "costNote", "用量摘要未提供今日 Token 与今日费用");
                Set(agent, "source", "LIVE · Cursor usage-summary · 项目来自本机工作区");
                Set(agent, "usageUpdatedAt", DateTimeOffset.Now.ToString("o"));
            }
            catch { Set(agent, "error", true); Set(agent, "source", "Cursor 实时用量接口暂不可用或凭据已失效"); }
            return agent;
        }

        private async Task<Dictionary<string, object>> DeepSeek(Dictionary<string, object> agent)
        {
            string key = Environment.GetEnvironmentVariable("DEEPSEEK_API_KEY");
            if (string.IsNullOrWhiteSpace(key)) { Set(agent, "source", "未配置 DEEPSEEK_API_KEY · 本地会话没有用量字段"); return agent; }
            Set(agent, "configured", true);
            try
            {
                Dictionary<string, object> data = await Request("https://api.deepseek.com/user/balance", key, null, null);
                object[] balances = List(Get(data, "balance_infos")) ?? new object[0];
                object balance = balances.FirstOrDefault(x => Text(Get(x, "currency")) == "CNY") ?? balances.FirstOrDefault();
                double? amount = Number(Get(balance, "total_balance"));
                Set(agent, "connected", true);
                Set(agent, "plan", "DeepSeek Harness · API");
                Set(agent, "quotaLabel", "DeepSeek API 可用余额");
                Set(agent, "quotaDisplay", amount.HasValue ? (Text(Get(balance, "currency")) == "USD" ? "$" : "¥") + amount.Value.ToString("0.00", CultureInfo.InvariantCulture) : "--");
                Set(agent, "reset", Convert.ToString(Get(data, "is_available")) == "False" ? "余额不足" : "按量付费");
                Set(agent, "secondaryLabel", "充值 / 赠送余额");
                Set(agent, "secondaryValue", Text(Get(balance, "topped_up_balance")) + " / " + Text(Get(balance, "granted_balance")));
                Set(agent, "costNote", "余额接口未提供今日 Token 与今日费用");
                Set(agent, "source", "LIVE · DeepSeek user/balance · 项目来自本机会话");
                Set(agent, "usageUpdatedAt", DateTimeOffset.Now.ToString("o"));
            }
            catch { Set(agent, "error", true); Set(agent, "source", "DeepSeek 余额接口暂不可用或密钥已失效"); }
            return agent;
        }

        // agents-local collectors own tokens/history/projects; the shell only merges the
        // live quota fields of agents whose usageUpdatedAt is older than UsageMaxAge.
        public async Task<string> UsageJson()
        {
            string file = Path.Combine(_contentDirectory, "data", "agent-usage.json");
            string text;
            Dictionary<string, object> payload;
            try
            {
                text = File.ReadAllText(file);
                payload = Obj(_json.DeserializeObject(text));
            }
            catch { return "{\"updatedAt\":null,\"agents\":{}}"; }
            if (payload == null) return text;
            if (!await _usageGate.WaitAsync(0).ConfigureAwait(false)) return text;
            try
            {
                string refreshed = await RefreshStaleUsage(payload).ConfigureAwait(false);
                if (refreshed == null) return text;
                try { WriteAtomic(file, refreshed); } catch { }
                return refreshed;
            }
            finally { _usageGate.Release(); }
        }

        private static bool Credential(string name)
        {
            return !string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable(name));
        }

        private bool UsageDue(string id, Dictionary<string, object> agent)
        {
            DateTime attempt;
            if (_usageAttemptAt.TryGetValue(id, out attempt) && (DateTime.UtcNow - attempt) < UsageMaxAge) return false;
            if (Convert.ToBoolean(Get(agent, "error"))) return true;
            string raw = Text(Get(agent, "usageUpdatedAt"));
            if (raw.Length == 0) return true;
            DateTimeOffset stamp;
            if (!DateTimeOffset.TryParse(raw, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out stamp)) return true;
            return (DateTimeOffset.Now - stamp) >= UsageMaxAge;
        }

        private async Task<string> RefreshStaleUsage(Dictionary<string, object> payload)
        {
            Dictionary<string, object> agents = Obj(Get(payload, "agents"));
            if (agents == null) return null;
            List<string> ids = new List<string> { "kimi", "cursor", "dsh" };
            bool changed = false;
            for (int i = 0; i < ids.Count; i++)
            {
                string id = ids[i];
                Dictionary<string, object> agent = Obj(Get(agents, id));
                if (agent == null) continue;
                string credential = id == "kimi" ? "KIMI_API_KEY" : id == "cursor" ? "CURSOR_USAGE_SESSION_TOKEN" : "DEEPSEEK_API_KEY";
                if (!Credential(credential) || !UsageDue(id, agent)) continue;
                _usageAttemptAt[id] = DateTime.UtcNow;
                Dictionary<string, object> working = id == "kimi" ? await Kimi(agent) : id == "cursor" ? await Cursor(agent) : await DeepSeek(agent);
                // A failed request must not replace the last good snapshot the collectors wrote.
                if (working == null || Convert.ToBoolean(Get(working, "error"))) continue;
                Set(agents, id, working);
                changed = true;
            }
            if (!changed) return null;
            Set(payload, "updatedAt", DateTimeOffset.Now.ToString("o"));
            return _json.Serialize(payload);
        }

        private static void WriteAtomic(string file, string content)
        {
            string temp = file + ".tmp";
            File.WriteAllText(temp, content, new UTF8Encoding(false));
            try { File.Replace(temp, file, null); }
            catch
            {
                File.Copy(temp, file, true);
                File.Delete(temp);
            }
        }

        private static string IconFor(int code)
        {
            if (code == 0 || code == 1) return "☀";
            if (code == 2) return "◒";
            if (code == 3) return "☁";
            if (code == 45 || code == 48) return "≋";
            if (code >= 95) return "ϟ";
            if (code >= 71 && code <= 77) return "雪";
            return "雨";
        }
        private static string ConditionFor(int code)
        {
            Dictionary<int, string> names = new Dictionary<int, string> { {0,"晴"},{1,"大部晴朗"},{2,"多云"},{3,"阴"},{45,"雾"},{48,"雾凇"},{51,"毛毛雨"},{53,"毛毛雨"},{55,"毛毛雨"},{61,"小雨"},{63,"中雨"},{65,"大雨"},{71,"小雪"},{73,"中雪"},{75,"大雪"},{80,"阵雨"},{81,"阵雨"},{82,"强阵雨"},{95,"雷雨"},{96,"雷雨冰雹"},{99,"雷雨冰雹"} };
            return names.ContainsKey(code) ? names[code] : "天气变化中";
        }

        private static string AirLevel(int aqi)
        {
            if (aqi <= 50) return "优";
            if (aqi <= 100) return "良";
            if (aqi <= 150) return "轻度";
            if (aqi <= 200) return "中度";
            if (aqi <= 300) return "重度";
            return "严重";
        }
        private static string AirAdvice(int aqi)
        {
            if (aqi <= 50) return "适合开窗通风";
            if (aqi <= 100) return "可以正常出行";
            if (aqi <= 150) return "敏感人群减少外出";
            if (aqi <= 200) return "减少长时间户外活动";
            if (aqi <= 300) return "尽量留在室内";
            return "避免外出";
        }
        private static string AirShort(int aqi)
        {
            if (aqi <= 50) return "适合开窗";
            if (aqi <= 100) return "正常出行";
            if (aqi <= 150) return "敏感人群注意";
            if (aqi <= 200) return "减少户外";
            if (aqi <= 300) return "留在室内";
            return "避免外出";
        }
        private async Task<Dictionary<string, object>> AirQuality(string latitude, string longitude)
        {
            try
            {
                string query = "latitude=" + latitude + "&longitude=" + longitude + "&current=european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide&timezone=auto";
                Dictionary<string, object> quality = await Request("https://air-quality-api.open-meteo.com/v1/air-quality?" + query, null, null, null);
                object current = Get(quality, "current");
                double? aqi = Number(Get(current, "european_aqi"));
                if (!aqi.HasValue) return null;
                int rounded = (int)Math.Round(aqi.Value);
                Dictionary<string, object> air = new Dictionary<string, object>();
                air["aqi"] = rounded;
                air["level"] = AirLevel(rounded);
                air["pm25"] = Number(Get(current, "pm2_5"));
                air["pm10"] = Number(Get(current, "pm10"));
                air["o3"] = Number(Get(current, "ozone"));
                air["no2"] = Number(Get(current, "nitrogen_dioxide"));
                air["advice"] = AirAdvice(rounded);
                air["short"] = AirShort(rounded);
                air["updatedAt"] = Get(current, "time");
                return air;
            }
            catch { return null; }
        }

        public async Task<string> WeatherJson(string city, string requestId)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(city)) city = "北京";
                city = city.Trim();
                if (city.Length > 40) city = city.Substring(0, 40);
                Dictionary<string, object> geo = await Request("https://geocoding-api.open-meteo.com/v1/search?name=" + Uri.EscapeDataString(city) + "&count=1&language=zh&format=json", null, null, null);
                object[] results = List(Get(geo, "results")) ?? new object[0];
                if (results.Length == 0) throw new InvalidOperationException("city");
                object place = results[0];
                string query = "latitude=" + Text(Get(place, "latitude")) + "&longitude=" + Text(Get(place, "longitude")) + "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code&timezone=auto&forecast_days=2";
                Dictionary<string, object> forecast = await Request("https://api.open-meteo.com/v1/forecast?" + query, null, null, null);
                object current = Get(forecast, "current"), hourly = Get(forecast, "hourly");
                object[] times = List(Get(hourly, "time")) ?? new object[0], temperatures = List(Get(hourly, "temperature_2m")) ?? new object[0], codes = List(Get(hourly, "weather_code")) ?? new object[0];
                int start = 0;
                for (int i = 0; i < times.Length; i++) if (string.CompareOrdinal(Text(times[i]), Text(Get(current, "time"))) >= 0) { start = i; break; }
                List<object> hours = new List<object>();
                for (int i = start; i < Math.Min(times.Length, start + 6); i++)
                {
                    double? temperature = Number(temperatures[i]);
                    hours.Add(new object[] { i == start ? "现在" : Text(times[i]).Substring(11, 5), IconFor((int)(Number(codes[i]) ?? 0)), temperature.HasValue ? Math.Round(temperature.Value).ToString("0", CultureInfo.InvariantCulture) + "°" : "--" });
                }
                string name = Text(Get(place, "name")), admin = Text(Get(place, "admin1"));
                Dictionary<string, object> output = new Dictionary<string, object> {
                    { "requestId", requestId }, { "city", name + (string.IsNullOrEmpty(admin) ? "" : " · " + admin) },
                    { "temperature", Number(Get(current, "temperature_2m")) }, { "condition", ConditionFor((int)(Number(Get(current, "weather_code")) ?? 0)) },
                    { "icon", IconFor((int)(Number(Get(current, "weather_code")) ?? 0)) }, { "feels", Number(Get(current, "apparent_temperature")) },
                    { "humidity", Number(Get(current, "relative_humidity_2m")) }, { "wind", Number(Get(current, "wind_speed_10m")) },
                    { "hours", hours.ToArray() }, { "source", "Open-Meteo" }, { "updatedAt", Get(current, "time") },
                    { "air", await AirQuality(Text(Get(place, "latitude")), Text(Get(place, "longitude"))) }
                };
                return _json.Serialize(output);
            }
            catch (Exception exception)
            {
                return _json.Serialize(new Dictionary<string, object> { { "requestId", requestId }, { "error", "天气服务暂时不可用" }, { "detail", exception.GetType().Name + ": " + exception.Message } });
            }
        }

        private static bool StockHongKong(string symbol)
        {
            return symbol != null && symbol.StartsWith("hk", StringComparison.Ordinal);
        }

        private static bool StockSymbol(string value)
        {
            if (string.IsNullOrEmpty(value) || value.Length < 7) return false;
            string head = value.Substring(0, 2).ToLowerInvariant();
            int digits = StockHongKong(head) ? 5 : 6;
            if (value.Length != 2 + digits) return false;
            if (head != "hk" && head != "sh" && head != "sz" && head != "bj") return false;
            for (int i = 2; i < value.Length; i++) if (value[i] < '0' || value[i] > '9') return false;
            return true;
        }

        private static List<string> StockSymbols(string symbols)
        {
            List<string> list = new List<string>();
            if (string.IsNullOrWhiteSpace(symbols)) return list;
            string[] parts = symbols.Split(',');
            for (int i = 0; i < parts.Length && list.Count < 5; i++)
            {
                string symbol = parts[i].Trim().ToLowerInvariant();
                if (StockSymbol(symbol) && !list.Contains(symbol)) list.Add(symbol);
            }
            return list;
        }

        private async Task<string> ReadText(string url, Encoding encoding)
        {
            using (HttpRequestMessage request = new HttpRequestMessage(HttpMethod.Get, url))
            using (CancellationTokenSource cancel = new CancellationTokenSource(3000))
            using (HttpResponseMessage response = await _http.SendAsync(request, cancel.Token).ConfigureAwait(false))
            {
                response.EnsureSuccessStatusCode();
                byte[] bytes = await response.Content.ReadAsByteArrayAsync().ConfigureAwait(false);
                return encoding.GetString(bytes);
            }
        }

        private static double? StockNumber(string value)
        {
            double parsed;
            return double.TryParse(value, NumberStyles.Float, CultureInfo.InvariantCulture, out parsed) ? parsed : (double?)null;
        }

        private static string StockTime(string value)
        {
            if (string.IsNullOrEmpty(value)) return "";
            int space = value.IndexOf(' ');
            if (space >= 0 && value.Length >= space + 9)
            {
                string clock = value.Substring(space + 1);
                if (clock.Length >= 8 && clock[2] == ':' && clock[5] == ':') return clock.Substring(0, 8);
            }
            if (value.Length >= 14 && value.IndexOf('/') < 0 && value.IndexOf(':') < 0)
                return value.Substring(8, 2) + ":" + value.Substring(10, 2) + ":" + value.Substring(12, 2);
            return "";
        }

        // Tencent qt.gtimg.cn, confirmed 2026-11-02: 1 name, 2 code, 3 price, 4 prev, 5 open,
        // 6 volume, 30 time, 31 change, 32 percent, 33 high, 34 low, 35 price/volume/amount,
        // 38 turnover, 39 PE, 44 market cap in 亿.
        private Dictionary<string, object> ParseQuote(string line)
        {
            int eq = line.IndexOf('=');
            if (eq < 2) return null;
            string symbol = line.Substring(0, eq).Trim();
            if (symbol.StartsWith("v_", StringComparison.Ordinal)) symbol = symbol.Substring(2);
            symbol = symbol.ToLowerInvariant();
            if (!StockSymbol(symbol)) return null;
            int openQuote = line.IndexOf('"');
            int closeQuote = line.LastIndexOf('"');
            if (openQuote < 0 || closeQuote <= openQuote) return null;
            string[] fields = line.Substring(openQuote + 1, closeQuote - openQuote - 1).Split('~');
            if (fields.Length < 45) return null;
            double? price = StockNumber(fields[3]);
            double? prev = StockNumber(fields[4]);
            bool halted = !price.HasValue || price.Value <= 0 || fields[1].IndexOf("停牌", StringComparison.Ordinal) >= 0;
            if (halted && prev.HasValue) price = prev;
            if (!price.HasValue) return null;
            bool hongKong = StockHongKong(symbol);
            double? amount = null;
            if (hongKong) amount = StockNumber(fields[37]);
            else
            {
                string[] trade = fields[35].Split('/');
                if (trade.Length >= 3) amount = StockNumber(trade[2]);
                if (!amount.HasValue)
                {
                    double? wan = StockNumber(fields[37]);
                    if (wan.HasValue) amount = wan.Value * 10000;
                }
            }
            double? turnover = StockNumber(fields[38]);
            if (hongKong && turnover.HasValue && turnover.Value == 0) turnover = null;
            double? cap = StockNumber(fields[44]);
            Dictionary<string, object> item = new Dictionary<string, object>();
            item["symbol"] = symbol;
            item["name"] = fields[1];
            item["price"] = price.Value;
            item["prevClose"] = prev.HasValue ? (object)prev.Value : null;
            item["open"] = StockNumber(fields[5]);
            item["high"] = StockNumber(fields[33]);
            item["low"] = StockNumber(fields[34]);
            item["change"] = StockNumber(fields[31]);
            item["changePct"] = StockNumber(fields[32]);
            item["volume"] = StockNumber(fields[6]);
            item["amount"] = amount.HasValue ? (object)amount.Value : null;
            item["turnover"] = turnover.HasValue ? (object)turnover.Value : null;
            item["pe"] = StockNumber(fields[39]);
            item["marketCap"] = cap.HasValue ? (object)(cap.Value * 100000000d) : null;
            item["time"] = StockTime(fields[30]);
            item["halted"] = halted;
            item["stale"] = false;
            if (prev.HasValue) _stockPrevClose[symbol] = prev.Value;
            return item;
        }

        public async Task<string> StockJson(string symbols, string requestId)
        {
            try
            {
                List<string> list = StockSymbols(symbols);
                if (list.Count == 0) return _json.Serialize(new Dictionary<string, object> { { "requestId", requestId }, { "error", "没有有效的股票代码" }, { "detail", "symbol" } });
                string key = string.Join(",", list.ToArray());
                if (_stockCacheItems != null && _stockCacheKey == key && (DateTime.UtcNow - _stockCacheAt).TotalSeconds < 2)
                    return _json.Serialize(new Dictionary<string, object> { { "requestId", requestId }, { "stale", false }, { "items", _stockCacheItems } });
                string body = await ReadText("https://qt.gtimg.cn/q=" + key, Encoding.GetEncoding(936)).ConfigureAwait(false);
                List<Dictionary<string, object>> items = new List<Dictionary<string, object>>();
                string[] lines = body.Split(new char[] { ';', '\n' }, StringSplitOptions.RemoveEmptyEntries);
                for (int i = 0; i < lines.Length; i++)
                {
                    Dictionary<string, object> item = ParseQuote(lines[i]);
                    if (item != null) items.Add(item);
                }
                if (items.Count == 0) return _json.Serialize(new Dictionary<string, object> { { "requestId", requestId }, { "error", "行情为空" }, { "detail", "empty" } });
                _stockCacheKey = key;
                _stockCacheItems = items;
                _stockCacheAt = DateTime.UtcNow;
                return _json.Serialize(new Dictionary<string, object> { { "requestId", requestId }, { "stale", false }, { "items", items } });
            }
            catch (Exception exception)
            {
                return _json.Serialize(new Dictionary<string, object> { { "requestId", requestId }, { "error", "行情暂时不可用" }, { "detail", exception.GetType().Name + ": " + exception.Message } });
            }
        }

        private static int MinuteSlot(string hhmm, string symbol)
        {
            if (hhmm == null || hhmm.Length != 4) return -1;
            int hour, minute;
            if (!int.TryParse(hhmm.Substring(0, 2), out hour) || !int.TryParse(hhmm.Substring(2, 2), out minute)) return -1;
            int mins = hour * 60 + minute;
            if (StockHongKong(symbol))
            {
                if (mins >= 570 && mins <= 720) return mins - 570;
                if (mins >= 780 && mins <= 960) return 151 + (mins - 780);
                return -1;
            }
            if (mins >= 570 && mins <= 690) return mins - 570;
            if (mins >= 780 && mins <= 900) return 121 + (mins - 780);
            return -1;
        }

        public async Task<string> StockMinuteJson(string symbol, string requestId)
        {
            try
            {
                symbol = symbol == null ? "" : symbol.Trim().ToLowerInvariant();
                if (!StockSymbol(symbol)) return _json.Serialize(new Dictionary<string, object> { { "requestId", requestId }, { "error", "没有有效的股票代码" }, { "detail", "symbol" } });
                string day = DateTime.Now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                string cacheKey = symbol + "|" + day;
                DateTime cachedAt;
                if (_minuteCache.ContainsKey(cacheKey) && _minuteCacheAt.TryGetValue(cacheKey, out cachedAt) && (DateTime.UtcNow - cachedAt).TotalSeconds < 60)
                {
                    Dictionary<string, object> cached = Obj(_json.DeserializeObject(_minuteCache[cacheKey]));
                    if (cached != null)
                    {
                        cached["requestId"] = requestId;
                        return _json.Serialize(cached);
                    }
                }
                Dictionary<string, object> root = await Request("https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=" + symbol, null, null, null).ConfigureAwait(false);
                object series = Get(Get(Get(Get(root, "data"), symbol), "data"), "data");
                object[] rows = List(series) ?? new object[0];
                List<Dictionary<string, object>> points = new List<Dictionary<string, object>>();
                for (int i = 0; i < rows.Length; i++)
                {
                    string[] parts = Text(rows[i]).Split(' ');
                    if (parts.Length < 2 || MinuteSlot(parts[0], symbol) < 0) continue;
                    double? price = StockNumber(parts[1]);
                    if (!price.HasValue) continue;
                    Dictionary<string, object> point = new Dictionary<string, object>();
                    point["t"] = parts[0].Substring(0, 2) + ":" + parts[0].Substring(2, 2);
                    point["p"] = price.Value;
                    double? volume = parts.Length > 2 ? StockNumber(parts[2]) : null;
                    if (volume.HasValue) point["v"] = volume.Value;
                    points.Add(point);
                }
                double? prev = _stockPrevClose.ContainsKey(symbol) ? _stockPrevClose[symbol] : (points.Count > 0 ? StockNumber(Text(points[0]["p"])) : (double?)null);
                Dictionary<string, object> output = new Dictionary<string, object>();
                output["requestId"] = requestId;
                output["symbol"] = symbol;
                output["date"] = day;
                output["prevClose"] = prev.HasValue ? (object)prev.Value : null;
                output["source"] = "tencent";
                output["points"] = points;
                _minuteCache[cacheKey] = _json.Serialize(output);
                _minuteCacheAt[cacheKey] = DateTime.UtcNow;
                return _minuteCache[cacheKey];
            }
            catch (Exception exception)
            {
                return _json.Serialize(new Dictionary<string, object> { { "requestId", requestId }, { "symbol", symbol }, { "error", "分时暂时不可用" }, { "detail", exception.GetType().Name + ": " + exception.Message } });
            }
        }

        public string OpenProject(string id)
        {
            try
            {
                string file = Path.Combine(_contentDirectory, "data", "agent-usage.json");
                Dictionary<string, object> payload = Obj(_json.DeserializeObject(File.ReadAllText(file)));
                object project = Get(Get(Get(payload, "agents"), id), "project");
                string folder = Text(Get(project, "path"));
                if (string.IsNullOrWhiteSpace(folder) || !Directory.Exists(folder)) return "本地项目目录不存在";
                System.Diagnostics.Process.Start("explorer.exe", folder);
                return "已打开项目所在文件夹";
            }
            catch { return "无法打开本地项目"; }
        }

        public async Task<string> NewsJson(string source, string requestId)
        {
            try
            {
                bool wscn = source == "wscn";
                string url = wscn
                    ? "https://api-one-wscn.awtmt.com/apiv1/content/lives?channel=global-channel&client=pc&limit=20"
                    : "https://np-listapi.eastmoney.com/comm/web/getFastNewsList?client=web&biz=web_724&fastColumn=102&pageSize=20&req_trace=1&sortEnd=";
                Dictionary<string, object> root = await Request(url, null, "BAROS/1.0", null);
                string label = wscn ? "见闻" : "东财";
                List<Dictionary<string, object>> items = new List<Dictionary<string, object>>();
                foreach (object entry in Items(wscn ? Get(Get(root, "data"), "items") : Get(Get(root, "data"), "fastNewsList")))
                {
                    Dictionary<string, object> row = Obj(entry);
                    if (row == null) continue;
                    string title = OneLine(wscn ? (Text(Get(row, "title")).Length > 0 ? Text(Get(row, "title")) : Text(Get(row, "content_text"))) : Text(Get(row, "title")));
                    if (title.Length == 0) continue;
                    string when = wscn ? UnixClock(Get(row, "display_time")) : Text(Get(row, "showTime"));
                    if (when.Length >= 16) when = when.Substring(11, 5);
                    if (when.Length == 0) when = "--:--";
                    string summary = OneLine(wscn ? Text(Get(row, "content_text")) : Text(Get(row, "summary")));
                    string bracket = "【" + title + "】";
                    if (summary.StartsWith(bracket)) summary = summary.Substring(bracket.Length).Trim();
                    if (summary == title) summary = "";
                    Dictionary<string, object> item = new Dictionary<string, object>();
                    item["id"] = Text(wscn ? Get(row, "id") : Get(row, "code"));
                    item["title"] = title;
                    item["summary"] = summary;
                    item["source"] = label;
                    item["when"] = when;
                    items.Add(item);
                    if (items.Count >= 20) break;
                }
                if (items.Count == 0) return _json.Serialize(new Dictionary<string, object> { { "requestId", requestId }, { "error", "快讯为空" }, { "detail", "empty" } });
                return _json.Serialize(new Dictionary<string, object> { { "requestId", requestId }, { "source", source }, { "items", items } });
            }
            catch (Exception exception)
            {
                return _json.Serialize(new Dictionary<string, object> { { "requestId", requestId }, { "error", "快讯暂时不可用" }, { "detail", exception.GetType().Name + ": " + exception.Message } });
            }
        }

        private static System.Collections.IEnumerable Items(object value)
        {
            object[] array = value as object[];
            if (array != null) return array;
            System.Collections.ArrayList list = value as System.Collections.ArrayList;
            if (list != null) return list;
            return new object[0];
        }

        private static string OneLine(string value)
        {
            if (string.IsNullOrWhiteSpace(value)) return "";
            return string.Join(" ", value.Split(new char[] { ' ', '\r', '\n', '\t' }, StringSplitOptions.RemoveEmptyEntries));
        }

        private static string UnixClock(object value)
        {
            double? seconds = Number(value);
            if (!seconds.HasValue) return "";
            return new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddSeconds(seconds.Value).ToLocalTime().ToString("HH:mm", CultureInfo.InvariantCulture);
        }

        public void Dispose() { _http.Dispose(); }
    }
}
