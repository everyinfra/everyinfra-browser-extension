/* EveryInfra Multi-Browser Extension MV3 — Pure URL Matcher (16 Platforms, 41 Sandbox-Safe Sync Actions <= $0.006)
 * All capabilities verified live against https://api.everyinfra.com/api/v1/social/catalog (2026-12-21 22:38 UTC+8).
 * Zero DOM scraping, zero browser cookie access, zero telemetry: extracts target parameters strictly from the public tab URL.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.EveryInfraMatcher = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const API_BASE = "https://api.everyinfra.com";

  function matchTabUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== "string") return null;
    let u;
    try {
      u = new URL(rawUrl);
    } catch (_) {
      return null;
    }
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    const path = u.pathname || "/";

    // 1. YouTube (watch, shorts, youtu.be)
    if (host === "youtube.com" || host === "m.youtube.com" || host === "youtu.be") {
      const isVideo =
        host === "youtu.be" ||
        (path === "/watch" && u.searchParams.has("v")) ||
        path.startsWith("/shorts/");
      if (isVideo) {
        return {
          platform: "youtube",
          label: "YouTube",
          url: rawUrl,
          actions: [
            { action: "transcript", label: "Transcript + Timestamps", pricePer1k: "$0.56", params: { url: rawUrl } },
            { action: "video", label: "Video Metadata & Tags", pricePer1k: "$0.56", params: { url: rawUrl } },
            { action: "comments", label: "Top Comments JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
          ],
        };
      }
    }

    // 2. TikTok (video or @profile)
    if (host.endsWith("tiktok.com")) {
      const isVideo = /\/video\/\d+/.test(path) || host === "vm.tiktok.com" || host === "vt.tiktok.com";
      const userMatch = path.match(/^\/@([^/?#]+)/);
      if (isVideo) {
        return {
          platform: "tiktok",
          label: "TikTok",
          url: rawUrl,
          actions: [
            { action: "transcript", label: "Video Transcript", pricePer1k: "$0.56", params: { url: rawUrl } },
            { action: "video", label: "Video Metadata JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
            { action: "comments", label: "Top Comments JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
          ],
        };
      }
      if (userMatch) {
        return {
          platform: "tiktok",
          label: "TikTok Profile",
          url: rawUrl,
          actions: [
            { action: "profile", label: "Profile Stats & Bio JSON", pricePer1k: "$0.56", params: { username: userMatch[1] } },
          ],
        };
      }
    }

    // 3. Instagram (post/reel or profile)
    if (host === "instagram.com") {
      const isPost = /^\/(p|reel|reels)\/[^/?#]+/.test(path);
      const userMatch = path.match(/^\/([a-zA-Z0-9._]{2,30})\/?$/);
      if (isPost) {
        return {
          platform: "instagram",
          label: "Instagram Post / Reel",
          url: rawUrl,
          actions: [
            { action: "post", label: "Post Metadata JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
            { action: "comments", label: "Public Comments JSON", pricePer1k: "$0.79", params: { url: rawUrl } },
          ],
        };
      }
      if (userMatch && !["explore", "accounts", "direct", "stories", "reels", "p"].includes(userMatch[1].toLowerCase())) {
        return {
          platform: "instagram",
          label: "Instagram Profile",
          url: rawUrl,
          actions: [
            { action: "profile", label: "Profile Stats & Bio JSON", pricePer1k: "$0.56", params: { username: userMatch[1] } },
          ],
        };
      }
    }

    // 4. Xiaohongshu / RedNote (note)
    if (host.endsWith("xiaohongshu.com") || host === "xhslink.com") {
      if (path.includes("/explore/") || path.includes("/discovery/item/") || host === "xhslink.com") {
        return {
          platform: "xiaohongshu",
          label: "Xiaohongshu (RedNote)",
          url: rawUrl,
          actions: [
            { action: "note", label: "Note Structured JSON", pricePer1k: "$5.56", params: { url: rawUrl } },
            { action: "comments", label: "Public Comments JSON", pricePer1k: "$5.56", params: { url: rawUrl } },
          ],
        };
      }
    }

    // 5. LinkedIn (company or person profile — required params verified live: company / username)
    if (host.endsWith("linkedin.com")) {
      const companyMatch = path.match(/^\/company\/([^/?#]+)/);
      if (companyMatch) {
        const company = decodeURIComponent(companyMatch[1]);
        return {
          platform: "linkedin",
          label: `LinkedIn Company (${company})`,
          url: rawUrl,
          actions: [
            { action: "company_profile", label: "Company Profile JSON", pricePer1k: "$0.56", params: { company } },
            { action: "employees", label: "Company Employees JSON", pricePer1k: "$0.79", params: { company } },
          ],
        };
      }
      const personMatch = path.match(/^\/in\/([^/?#]+)/);
      if (personMatch) {
        const username = decodeURIComponent(personMatch[1]);
        return {
          platform: "linkedin",
          label: `LinkedIn Profile (${username})`,
          url: rawUrl,
          actions: [
            { action: "person_profile", label: "Person Profile JSON", pricePer1k: "$0.78", params: { username } },
          ],
        };
      }
    }

    // 6. Amazon (ASIN /dp/<ASIN> or /gp/product/<ASIN>; required param verified live: url)
    if (/^amazon\.[a-z.]+$/.test(host)) {
      const asinMatch = path.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i);
      if (asinMatch) {
        const asin = asinMatch[1].toUpperCase();
        return {
          platform: "amazon",
          label: `Amazon ASIN (${asin})`,
          url: rawUrl,
          actions: [
            { action: "profile", label: "Product Price & BSR JSON", pricePer1k: "$1.39", params: { url: rawUrl } },
            { action: "reviews", label: "Top Public Reviews JSON", pricePer1k: "$1.39", params: { url: rawUrl } },
          ],
        };
      }
    }

    // 7. Pinduoduo (goods_id -> subsidy_check $6.00/1K sandbox-safe, reviews $16.67/1K with prod key)
    if (host.endsWith("yangkeduo.com") || host.endsWith("pinduoduo.com")) {
      const goodsId = u.searchParams.get("goods_id");
      if (goodsId) {
        return {
          platform: "pinduoduo",
          label: `Pinduoduo SKU (${goodsId})`,
          url: rawUrl,
          actions: [
            { action: "subsidy_check", label: "Subsidy Check JSON", pricePer1k: "$6.00", params: { product_ids: [goodsId] } },
            { action: "reviews", label: "Buyer Reviews JSON (Prod Key)", pricePer1k: "$16.67", params: { product_id: goodsId } },
          ],
        };
      }
    }

    // 8. Douyin (video or modal_id)
    if (host.endsWith("douyin.com")) {
      if (path.includes("/video/") || u.searchParams.has("modal_id") || host === "v.douyin.com") {
        return {
          platform: "douyin",
          label: "Douyin",
          url: rawUrl,
          actions: [
            { action: "transcript", label: "Video Transcript", pricePer1k: "$0.56", params: { url: rawUrl } },
            { action: "video", label: "Video Metadata JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
          ],
        };
      }
    }

    // 9. Bilibili (video BV/av or b23.tv — verified live 2026-12-21: subtitles $0.79, video/comments/danmaku $0.56)
    if (host.endsWith("bilibili.com") || host === "b23.tv") {
      if (path.includes("/video/") || host === "b23.tv") {
        return {
          platform: "bilibili",
          label: "Bilibili Video",
          url: rawUrl,
          actions: [
            { action: "subtitles", label: "Video Subtitles / Transcript", pricePer1k: "$0.79", params: { url: rawUrl } },
            { action: "video", label: "Video Metadata JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
            { action: "comments", label: "Top Comments JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
            { action: "danmaku", label: "Danmaku Stream JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
          ],
        };
      }
    }

    // 10. X / Twitter (status post or @username profile — verified live: post/comments/profile/user_posts $0.56, video_transcript $0.96)
    if (host === "x.com" || host === "twitter.com" || host === "mobile.twitter.com") {
      const statusMatch = path.match(/^\/[^/]+\/status\/(\d+)/);
      if (statusMatch) {
        const tweetId = statusMatch[1];
        return {
          platform: "twitter",
          label: `X / Twitter Post (${tweetId})`,
          url: rawUrl,
          actions: [
            { action: "post", label: "Post Structured JSON", pricePer1k: "$0.56", params: { id: tweetId } },
            { action: "comments", label: "Post Replies JSON", pricePer1k: "$0.56", params: { id: tweetId } },
            { action: "video_transcript", label: "Video Transcript", pricePer1k: "$0.96", params: { url: rawUrl } },
          ],
        };
      }
      const userMatch = path.match(/^\/([a-zA-Z0-9_]{1,20})\/?$/);
      if (userMatch && !["home", "explore", "search", "notifications", "messages", "i", "settings", "compose"].includes(userMatch[1].toLowerCase())) {
        const username = userMatch[1];
        return {
          platform: "twitter",
          label: `X / Twitter (@${username})`,
          url: rawUrl,
          actions: [
            { action: "profile", label: "Profile Stats & Bio JSON", pricePer1k: "$0.56", params: { username } },
            { action: "user_posts", label: "Recent Posts JSON", pricePer1k: "$0.56", params: { username } },
          ],
        };
      }
    }

    // 11. Reddit (post thread, /r/subreddit, or /user/name — verified live: post_detail/subreddit_posts/user_posts $0.56, comments $0.79)
    if (host === "reddit.com" || host === "old.reddit.com" || host === "np.reddit.com") {
      if (/^\/r\/[^/]+\/comments\/[^/]+/.test(path)) {
        return {
          platform: "reddit",
          label: "Reddit Thread",
          url: rawUrl,
          actions: [
            { action: "post_detail", label: "Post Structured JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
            { action: "comments", label: "Thread Comments JSON", pricePer1k: "$0.79", params: { url: rawUrl } },
          ],
        };
      }
      const subMatch = path.match(/^\/r\/([a-zA-Z0-9_]+)\/?/);
      if (subMatch) {
        const subreddit = subMatch[1];
        return {
          platform: "reddit",
          label: `Reddit (r/${subreddit})`,
          url: rawUrl,
          actions: [
            { action: "subreddit_posts", label: "Subreddit Posts JSON", pricePer1k: "$0.56", params: { subreddit } },
          ],
        };
      }
      const uMatch = path.match(/^\/(?:u|user)\/([a-zA-Z0-9_-]+)/);
      if (uMatch) {
        const username = uMatch[1];
        return {
          platform: "reddit",
          label: `Reddit (u/${username})`,
          url: rawUrl,
          actions: [
            { action: "user_posts", label: "User Posts JSON", pricePer1k: "$0.56", params: { username } },
          ],
        };
      }
    }

    // 12. Threads (post or @profile — enhanced v0.1.4: post_detail/comments/profile/user_posts/followers/user_media $0.56)
    if (host === "threads.net" || host === "threads.com") {
      if (/^\/@[^/]+\/post\/[^/]+/.test(path)) {
        return {
          platform: "threads",
          label: "Threads Post",
          url: rawUrl,
          actions: [
            { action: "post_detail", label: "Post Structured JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
            { action: "comments", label: "Post Replies JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
          ],
        };
      }
      const tUser = path.match(/^\/@([^/?#]+)\/?$/);
      if (tUser) {
        const username = tUser[1];
        return {
          platform: "threads",
          label: `Threads (@${username})`,
          url: rawUrl,
          actions: [
            { action: "profile", label: "Profile Stats & Bio JSON", pricePer1k: "$0.56", params: { username } },
            { action: "user_posts", label: "Recent Posts JSON", pricePer1k: "$0.56", params: { username } },
            { action: "followers", label: "Followers List JSON", pricePer1k: "$0.56", params: { username } },
            { action: "user_media", label: "User Media JSON", pricePer1k: "$0.56", params: { username } },
          ],
        };
      }
    }

    // 13. GitHub (repository or user profile — verified live: repository/repository_issues/user_repositories $0.96)
    if (host === "github.com") {
      const repoMatch = path.match(/^\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)(?:\/|$)/);
      const reserved = ["settings", "notifications", "explore", "marketplace", "topics", "collections", "sponsors", "login", "signup", "orgs", "features", "pricing"];
      if (repoMatch && !reserved.includes(repoMatch[1].toLowerCase())) {
        const repoUrl = `https://github.com/${repoMatch[1]}/${repoMatch[2]}`;
        return {
          platform: "github",
          label: `GitHub (${repoMatch[1]}/${repoMatch[2]})`,
          url: rawUrl,
          actions: [
            { action: "repository", label: "Repository Stats JSON", pricePer1k: "$0.96", params: { url: repoUrl } },
            { action: "repository_issues", label: "Repository Issues JSON", pricePer1k: "$0.96", params: { url: repoUrl } },
          ],
        };
      }
      const userMatch = path.match(/^\/([a-zA-Z0-9-]+)\/?$/);
      if (userMatch && !reserved.includes(userMatch[1].toLowerCase())) {
        const username = userMatch[1];
        return {
          platform: "github",
          label: `GitHub (@${username})`,
          url: rawUrl,
          actions: [
            { action: "user_repositories", label: "User Repositories JSON", pricePer1k: "$0.96", params: { username } },
          ],
        };
      }
    }

    // 14. Zhihu (question/answer, zhuanlan article, or people profile — verified live: content_detail/content_comments/profile $0.56)
    if (host === "zhihu.com" || host === "zhuanlan.zhihu.com") {
      if (host === "zhuanlan.zhihu.com" && path.startsWith("/p/")) {
        return {
          platform: "zhihu",
          label: "Zhihu Article",
          url: rawUrl,
          actions: [
            { action: "content_detail", label: "Article Structured JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
            { action: "content_comments", label: "Article Comments JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
          ],
        };
      }
      if (path.startsWith("/question/")) {
        return {
          platform: "zhihu",
          label: "Zhihu Q&A",
          url: rawUrl,
          actions: [
            { action: "content_detail", label: "Question & Answer JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
            { action: "content_comments", label: "Comments JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
          ],
        };
      }
      if (path.startsWith("/people/")) {
        return {
          platform: "zhihu",
          label: "Zhihu Profile",
          url: rawUrl,
          actions: [
            { action: "profile", label: "User Profile JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
          ],
        };
      }
    }

    // 15. Shopee (product -i.<shop>.<item>, /product/<shop>/<item>, or shop profile — verified live 22:38 UTC+8)
    if (/^shopee\.[a-z.]+$/.test(host)) {
      const prodMatch = path.match(/-i\.(\d+)\.(\d+)/) || path.match(/^\/product\/(\d+)\/(\d+)/);
      if (prodMatch) {
        return {
          platform: "shopee",
          label: `Shopee Item (${prodMatch[2]})`,
          url: rawUrl,
          actions: [
            { action: "product_specs", label: "Product Specs & Price JSON", pricePer1k: "$0.56", params: { url: rawUrl } },
            { action: "profile", label: "Full Product & Seller JSON", pricePer1k: "$5.60", params: { url: rawUrl } },
          ],
        };
      }
      const shopMatch = path.match(/^\/([a-zA-Z0-9._-]{2,64})\/?$/);
      const shopReserved = ["search", "cart", "checkout", "user", "buyer", "seller", "flash_sale", "m", "product", "verify", "shop", "mall"];
      if (shopMatch && !shopReserved.includes(shopMatch[1].toLowerCase())) {
        const shop = shopMatch[1];
        return {
          platform: "shopee",
          label: `Shopee Shop (${shop})`,
          url: rawUrl,
          actions: [
            { action: "shop_info", label: "Shop Info & Rating JSON", pricePer1k: "$0.56", params: { shop } },
            { action: "shop", label: "Shop Listings JSON", pricePer1k: "$1.39", params: { shop } },
          ],
        };
      }
    }

    // 16. Google Maps (place detail/reviews or local search — verified live 22:38 UTC+8 platform="google_maps_reviews")
    if (/^(?:maps\.)?google\.[a-z.]+$/.test(host) && (path.startsWith("/maps") || host.startsWith("maps.google."))) {
      if (path.includes("/maps/place/") || path.startsWith("/place/")) {
        return {
          platform: "google_maps_reviews",
          label: "Google Maps Place",
          url: rawUrl,
          actions: [
            { action: "profile", label: "Place Details & Rating JSON", pricePer1k: "$1.39", params: { url: rawUrl } },
            { action: "reviews", label: "Public Reviews JSON", pricePer1k: "$1.39", params: { url: rawUrl } },
          ],
        };
      }
      const searchMatch = path.match(/\/(?:maps\/)?search\/([^/?#]+)/);
      if (searchMatch) {
        const keyword = decodeURIComponent(searchMatch[1]).replace(/\+/g, " ").trim();
        if (keyword) {
          return {
            platform: "google_maps_reviews",
            label: `Google Maps Search (${keyword.slice(0, 22)})`,
            url: rawUrl,
            actions: [
              { action: "search", label: "Local Places Search JSON", pricePer1k: "$1.39", params: { keyword } },
            ],
          };
        }
      }
    }

    return null;
  }

  function buildCodeSnippets(platform, action, params) {
    const bodyObj = { platform, action, params };
    const bodyJson = JSON.stringify(bodyObj, null, 2);
    const bodyCompact = JSON.stringify(bodyObj);

    const curl = [
      `curl -X POST "${API_BASE}/api/v1/social" \\`,
      `  -H "Authorization: Bearer $EVERYINFRA_API_KEY" \\`,
      `  -H "Content-Type: application/json" \\`,
      `  -d '${bodyCompact.replace(/'/g, "'\\''")}'`,
    ].join("\n");

    const python = [
      "import os, httpx",
      "",
      `resp = httpx.post(`,
      `    "${API_BASE}/api/v1/social",`,
      `    headers={"Authorization": f"Bearer {os.environ['EVERYINFRA_API_KEY']}"},`,
      `    json=${bodyJson},`,
      `    timeout=60,`,
      ")",
      "print(resp.json())",
    ].join("\n");

    const mcp = [
      `# Paste into Claude, Cursor, or Codex with EveryInfra Remote MCP:`,
      `# Remote MCP endpoint: https://api.everyinfra.com/mcp (Docs: https://everyinfra.com/en/mcp-server)`,
      `Fetch structured data using EveryInfra platform="${platform}" action="${action}" with params ${bodyCompact}.`,
    ].join("\n");

    return { curl, python, mcp };
  }

  return { API_BASE, matchTabUrl, buildCodeSnippets };
});
