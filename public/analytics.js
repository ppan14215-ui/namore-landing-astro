(function () {
  var POSTHOG_PROJECT_KEY = 'phc_yK5hjiKAj644TyvuzwaVSFhvMQwVUai2YPoJTBEBBxUA';
  var POSTHOG_HOST = 'https://eu.i.posthog.com';

  // Never track local file previews or anything that is not the live site.
  // (Before 2026-08-30 `file:///Users/julian/...` previews landed in PostHog
  //  as real pageviews.)
  if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') return;

  function isConfigured() {
    return POSTHOG_PROJECT_KEY && POSTHOG_PROJECT_KEY.indexOf('REPLACE_WITH_') !== 0;
  }

  function trackingParams() {
    var params = new URLSearchParams(window.location.search);
    var keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id'];
    return keys.reduce(function (result, key) {
      var value = params.get(key);
      if (value) result[key] = value;
      return result;
    }, {});
  }

  /* ------------------------------------------------------------------ *
   * Channel classification
   *
   * Replaces the old behaviour where EVERY visit carrying any UTM fired
   * `pinterest_landing_visit`. Over the 60 days to 2026-08-30 that event
   * fired 13 times: 11 of them were ChatGPT, 2 were actually Pinterest.
   *
   * Rules, in order:
   *   1. utm_source wins over the referrer (a UTM is a deliberate tag).
   *   2. Assistants are their own channel — ChatGPT strips the referrer,
   *      so without the UTM they are indistinguishable from `direct`.
   *   3. Everything unmatched keeps its raw domain in channel_detail, so a
   *      new source shows up as `referral / <domain>` instead of vanishing.
   * ------------------------------------------------------------------ */

  var AI_ASSISTANTS = [
    ['chatgpt', /(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$|(^|\.)openai\.com$/],
    ['perplexity', /(^|\.)perplexity\.ai$/],
    ['claude', /(^|\.)claude\.ai$|(^|\.)anthropic\.com$/],
    ['gemini', /(^|\.)gemini\.google\.com$|(^|\.)bard\.google\.com$/],
    ['copilot', /(^|\.)copilot\.microsoft\.com$/],
    ['you', /(^|\.)you\.com$/],
    ['grok', /(^|\.)grok\.com$|(^|\.)x\.ai$/]
  ];

  var SEARCH_ENGINES = [
    ['google', /(^|\.)google\.[a-z.]+$|^search\.google\.com$/],
    ['bing', /(^|\.)bing\.com$/],
    ['duckduckgo', /(^|\.)duckduckgo\.com$/],
    ['ecosia', /(^|\.)ecosia\.org$/],
    ['yahoo', /(^|\.)search\.yahoo\.com$|(^|\.)yahoo\.[a-z.]+$/],
    ['startpage', /(^|\.)startpage\.com$/],
    ['brave', /(^|\.)search\.brave\.com$/],
    ['qwant', /(^|\.)qwant\.com$/],
    ['yandex', /(^|\.)yandex\.[a-z.]+$/],
    ['hulbee', /(^|\.)hulbee\.com$/]
  ];

  var SOCIAL = [
    ['pinterest', /(^|\.)pinterest\.[a-z.]+$|^com\.pinterest$/],
    ['tiktok', /(^|\.)tiktok\.com$|^com\.zhiliaoapp\.musically$/],
    ['reddit', /(^|\.)reddit\.com$|^com\.reddit\.frontpage$/],
    ['instagram', /(^|\.)instagram\.com$|^com\.instagram\.android$/],
    ['facebook', /(^|\.)facebook\.com$|^com\.facebook\./],
    ['threads', /(^|\.)threads\.(net|com)$/],
    ['x', /(^|\.)twitter\.com$|(^|\.)t\.co$|(^|\.)x\.com$/],
    ['linkedin', /(^|\.)linkedin\.com$|(^|\.)lnkd\.in$/],
    ['youtube', /(^|\.)youtube\.com$|(^|\.)youtu\.be$/],
    ['snapchat', /(^|\.)snapchat\.com$/],
    ['whatsapp', /(^|\.)whatsapp\.com$|^com\.whatsapp$/],
    ['telegram', /(^|\.)t\.me$|(^|\.)telegram\.org$/]
  ];

  var EMAIL = [
    ['gmail', /(^|\.)mail\.google\.com$|^com\.google\.android\.gm$/],
    ['outlook', /(^|\.)outlook\.(com|live\.com|office\.com)$/],
    ['other_mail', /(^|\.)mail\./]
  ];

  function matchList(list, host) {
    for (var i = 0; i < list.length; i++) if (list[i][1].test(host)) return list[i][0];
    return '';
  }

  function normaliseUtmSource(src) {
    var s = String(src || '').toLowerCase().trim();
    if (!s) return '';
    if (/chatgpt|openai/.test(s)) return 'chatgpt';
    if (/perplexity/.test(s)) return 'perplexity';
    if (/claude|anthropic/.test(s)) return 'claude';
    if (/gemini|bard/.test(s)) return 'gemini';
    if (/copilot/.test(s)) return 'copilot';
    if (/pinterest/.test(s)) return 'pinterest';
    if (/tiktok/.test(s)) return 'tiktok';
    if (/reddit/.test(s)) return 'reddit';
    if (/instagram/.test(s)) return 'instagram';
    if (/facebook|^fb$/.test(s)) return 'facebook';
    return s.replace(/[^a-z0-9._-]+/g, '_');
  }

  function referrerHost() {
    try {
      if (!document.referrer) return '';
      return new URL(document.referrer).hostname.toLowerCase();
    } catch (e) { return ''; }
  }

  /* In-app browsers. TikTok strips the referrer, so a tap on a TikTok bio
   * link without UTMs landed as `direct`: in the 30 days to 2026-12-19 all
   * 20 landing views from the TikTok app were `direct` (PostHog
   * $raw_user_agent). The user agent still names the app, so a visit with
   * neither UTM nor referrer is credited to that app (channel_method
   * `inapp_ua`). Threads must stay above Instagram: its agent names both. */
  var INAPP_UA = [
    ['tiktok', /musical_ly|BytedanceWebview|TikTok/i],
    ['threads', /Barcelona/],
    ['instagram', /Instagram/],
    ['facebook', /FBAN|FBAV|FB_IAB|FB4A|FBIOS/],
    ['pinterest', /Pinterest/i],
    ['snapchat', /Snapchat/i],
    ['linkedin', /LinkedInApp/i]
  ];

  function inAppBrowser() {
    try { return matchList(INAPP_UA, navigator.userAgent || ''); } catch (e) { return ''; }
  }

  function isSameSite(host) {
    return !!host && (host === window.location.hostname || /(^|\.)namore\.app$/.test(host));
  }

  var AI_UTM = ['chatgpt', 'perplexity', 'claude', 'gemini', 'copilot'];
  var SOCIAL_UTM = ['pinterest', 'tiktok', 'reddit', 'instagram', 'facebook'];

  function classify(utm) {
    var host = referrerHost();
    var src = normaliseUtmSource(utm.utm_source);

    // 1. Explicit UTM tag wins.
    if (src) {
      if (AI_UTM.indexOf(src) !== -1) return { channel: 'ai_assistant', detail: src };
      if (SOCIAL_UTM.indexOf(src) !== -1) return { channel: 'social', detail: src };
      if (/^(newsletter|email|mail)$/.test(src)) return { channel: 'email', detail: src };
      if (/^(blog|namore_blog|namore)$/.test(src)) return { channel: 'internal', detail: src };
      return { channel: 'campaign', detail: src };
    }

    // 2. No UTM — read the referrer; with no referrer, the in-app browser.
    if (!host) {
      var app = inAppBrowser();
      if (app) return { channel: 'social', detail: app };
      return { channel: 'direct', detail: 'no_referrer' };
    }
    if (isSameSite(host)) return { channel: 'internal', detail: host };

    var m;
    if ((m = matchList(AI_ASSISTANTS, host))) return { channel: 'ai_assistant', detail: m };
    if ((m = matchList(SEARCH_ENGINES, host))) return { channel: 'organic_search', detail: m };
    if ((m = matchList(SOCIAL, host))) return { channel: 'social', detail: m };
    if ((m = matchList(EMAIL, host))) return { channel: 'email', detail: m };
    return { channel: 'referral', detail: host };
  }

  /* ------------------------------------------------------------------ *
   * Page type — separates acquisition traffic from product / store traffic.
   *
   * /privacy.html alone was 112 of 498 "direct" sessions in the 30 days to
   * 2026-08-30: those are App Store and Play listing privacy links, not
   * website visitors. /join/* are pairing invites sent between partners.
   * Both belong in their own bucket, never in an acquisition report.
   * ------------------------------------------------------------------ */
  function pageType(path) {
    if (/^\/(privacy|impressum|terms|agb)/.test(path)) return 'legal_store_link';
    if (/^\/join(\/|$)/.test(path)) return 'pairing_invite';
    if (/^\/auth(\/|$)/.test(path)) return 'auth';
    if (/\/blog(\/|$)/.test(path)) return 'blog';
    if (/^\/names(\/|$)/.test(path)) return 'names_directory';
    if (/^\/(de|es)?\/?$/.test(path)) return 'home';
    return 'other';
  }

  function pageLang(path) {
    if (path.indexOf('/de/') === 0 || path === '/de') return 'de';
    if (path.indexOf('/es/') === 0 || path === '/es') return 'es';
    return 'en';
  }

  var utm = trackingParams();
  var cls = classify(utm);
  var path = window.location.pathname || '/';

  // Attribution block registered as super properties: every later event
  // (app_store_click, google_play_click, …) carries the same channel.
  var attribution = Object.assign({
    channel: cls.channel,
    channel_detail: cls.detail,
    referrer_domain: referrerHost() || '$direct',
    inapp_browser: inAppBrowser() || 'none',
    channel_method: utm.utm_source ? 'utm' : (referrerHost() ? 'referrer' : (inAppBrowser() ? 'inapp_ua' : 'none')),
    page_type: pageType(path),
    page_path: path,
    page_lang: pageLang(path),
    is_acquisition: ['legal_store_link', 'pairing_invite', 'auth', 'internal'].indexOf(pageType(path)) === -1
      && cls.channel !== 'internal'
  }, utm);

  window.namoreTracking = utm;          // kept for backwards compatibility
  window.namoreAttribution = attribution;

  /* ------------------------------------------------------------------ *
   * Store campaign pass-through (branch cos/tracking-2026-09-29)
   *
   * Store buttons used to be bare links, so an install could never be tied
   * to the landing visit's campaign. Now every App Store / Google Play link
   * carries the campaign into the store:
   *   - App Store: `ct` (campaign token, max 40 chars) and `pt` (provider
   *     token). Apple only attributes `ct` when `pt` is present, so set
   *     APPLE_PROVIDER_TOKEN (App Store Connect → Apps → App Analytics →
   *     Campaigns → "Generate a Campaign Link" shows pt=…). Empty = ct only.
   *   - Google Play: `referrer=` URL-encoded utm_* string (Play Console
   *     acquisition reports + Install Referrer API inside the app).
   * Campaign = this page's UTMs; without UTMs, the classified channel
   * (e.g. social/instagram from the referrer). Nothing is stored on the
   * device — consistent with the consent-free config below.
   * Existing app_store_click / google_play_click events are unchanged; a new
   * `store_click` event carries the exact campaign sent to the store.
   * ------------------------------------------------------------------ */
  var APPLE_PROVIDER_TOKEN = ''; // TODO(owner): paste the numeric pt value from App Store Connect
  var APP_STORE_RE = /(^|\/\/)apps\.apple\.com\/[^?#]*id6766572995/;
  var PLAY_RE = /(^|\/\/)play\.google\.com\/store\/apps\/details[^#]*[?&]id=com\.julian\.namore/;

  function slugPart(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  }

  function storeCampaign() {
    var detail = cls.detail && cls.detail !== 'no_referrer' ? cls.detail : '';
    return {
      source: slugPart(utm.utm_source || detail || cls.channel) || 'direct',
      medium: slugPart(utm.utm_medium || cls.channel) || 'none',
      campaign: slugPart(utm.utm_campaign) || ('web_' + slugPart(pageType(path))),
      content: slugPart(utm.utm_content),
      term: slugPart(utm.utm_term)
    };
  }

  function appStoreToken(c) {
    return [c.source, c.campaign, c.content].filter(Boolean).join('_').slice(0, 40).replace(/_+$/, '');
  }

  function playReferrer(c) {
    var parts = ['utm_source=' + c.source, 'utm_medium=' + c.medium, 'utm_campaign=' + c.campaign];
    if (c.content) parts.push('utm_content=' + c.content);
    if (c.term) parts.push('utm_term=' + c.term);
    return parts.join('&');
  }

  function storeOf(href) {
    if (APP_STORE_RE.test(href)) return 'app_store';
    if (PLAY_RE.test(href)) return 'google_play';
    return '';
  }

  // Returns the tagged URL. Links that already carry ct / referrer (e.g. a
  // hand-tagged partner link) are left exactly as they are.
  function tagStoreHref(href, c) {
    var store = storeOf(href);
    if (!store) return href;
    var u;
    try { u = new URL(href, window.location.href); } catch (e) { return href; }
    if (store === 'app_store') {
      if (u.searchParams.has('ct')) return href;
      u.searchParams.set('ct', appStoreToken(c));
      if (APPLE_PROVIDER_TOKEN) u.searchParams.set('pt', APPLE_PROVIDER_TOKEN);
    } else {
      if (u.searchParams.has('referrer')) return href;
      u.searchParams.set('referrer', playReferrer(c));
    }
    return u.toString();
  }

  var campaign = storeCampaign();

  function tagLink(link) {
    var raw = link.getAttribute('href') || '';
    var tagged = tagStoreHref(raw, campaign);
    if (tagged !== raw) link.setAttribute('href', tagged);
    return tagged;
  }

  function tagAllStoreLinks() {
    document.querySelectorAll('a[href*="apps.apple.com"], a[href*="play.google.com"]').forEach(tagLink);
  }

  // Capture phase: runs before the per-link click handlers below, so their
  // `href` property already shows the tagged URL. Also covers links that are
  // created after load (join page gate/sticky bar).
  function onStoreClick(event) {
    var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!link) return;
    var store = storeOf(link.getAttribute('href') || '');
    if (!store) return;
    var tagged = tagLink(link);
    if (!window.posthog || typeof window.posthog.capture !== 'function') return;
    var u;
    try { u = new URL(tagged); } catch (e) { u = null; }
    window.posthog.capture('store_click', Object.assign({}, attribution, {
      store: store,
      store_href: tagged,
      store_ct: store === 'app_store' && u ? (u.searchParams.get('ct') || '') : '',
      store_pt_set: store === 'app_store' && !!APPLE_PROVIDER_TOKEN,
      store_referrer: store === 'google_play' && u ? (u.searchParams.get('referrer') || '') : '',
      campaign_source: campaign.source,
      campaign_medium: campaign.medium,
      campaign_name: campaign.campaign,
      campaign_content: campaign.content,
      campaign_term: campaign.term,
      cta_location: (link.dataset && link.dataset.ctaLocation) || '',
      cta_message: (link.dataset && link.dataset.ctaMessage) || '',
      landing_url: window.location.href
    }));
  }

  // Test/debug handle; pure helpers only.
  window.namoreStoreLinks = { campaign: campaign, tag: tagStoreHref, appStoreToken: appStoreToken, playReferrer: playReferrer };

  if (!isConfigured()) {
    window.namoreAnalyticsConfigured = false;
    return;
  }

  !function (t, e) {
    var o, n, p, r;
    e.__SV || (window.posthog = e, e._i = [], e.init = function (i, s, a) {
      function g(t, e) {
        var o = e.split('.');
        2 == o.length && (t = t[o[0]], e = o[1]), t[e] = function () {
          t.push([e].concat(Array.prototype.slice.call(arguments, 0)));
        };
      }
      (p = t.createElement('script')).type = 'text/javascript';
      p.crossOrigin = 'anonymous';
      p.async = true;
      p.src = s.api_host.replace('.i.posthog.com', '-assets.i.posthog.com') + '/static/array.js';
      (r = t.getElementsByTagName('script')[0]).parentNode.insertBefore(p, r);
      var u = e;
      for (void 0 !== a ? u = e[a] = [] : a = 'posthog', u.people = u.people || [], u.toString = function (t) {
        var e = 'posthog';
        return 'posthog' !== a && (e += '.' + a), t || (e += ' (stub)'), e;
      }, u.people.toString = function () {
        return u.toString(1) + '.people (stub)';
      }, o = 'capture identify alias people.set people.set_once set_config register register_once unregister opt_out_capturing has_opted_out_capturing opt_in_capturing reset isFeatureEnabled onFeatureFlags reloadFeatureFlags getFeatureFlag getFeatureFlagPayload group'.split(' '), n = 0; n < o.length; n++) g(u, o[n]);
      e._i.push([i, s, a]);
    }, e.__SV = 1);
  }(document, window.posthog || []);

  // Exception autocapture (enabled in the PostHog project) also records errors
  // thrown by scripts that Facebook / Instagram inject into their in-app
  // browsers. They call a native bridge that is gone (Android: "Error invoking
  // postMessage: Java object is gone") or missing (iOS: window.webkit.
  // messageHandlers is undefined). This site has no postMessage code at all, so
  // these say nothing about namore.app; on 2026-11-10 they were 15 of 16
  // $exception events, all from FB/IG ad traffic. "Script error." is a
  // cross-origin error with no message or stack, so it can't be acted on either.
  var IN_APP_BROWSER_NOISE = [
    /Java object is gone/i,
    /window\.webkit\.messageHandlers/i,
    /^Script error\.?$/i,
  ];
  function dropInAppBrowserNoise(event) {
    if (!event || event.event !== '$exception') return event;
    try {
      var list = (event.properties && event.properties.$exception_list) || [];
      var noise = list.length > 0 && list.every(function (ex) {
        var msg = String((ex && ex.value) || '');
        return IN_APP_BROWSER_NOISE.some(function (re) { return re.test(msg); });
      });
      return noise ? null : event;
    } catch (e) {
      return event;
    }
  }

  // Consent-free configuration (TTDSG §25 / GDPR):
  // - persistence 'memory' → nothing is stored on or read from the visitor's
  //   device (no cookies, no localStorage), so no consent banner is required.
  // - session recording and autocapture are off: we only send anonymous
  //   pageviews plus the explicit attribution/CTA events below.
  // Trade-off: no cross-pageview visitor identity — each pageview is its own
  //   anonymous event, so "visitors" in any web query means "page loads".
  posthog.init(POSTHOG_PROJECT_KEY, {
    api_host: POSTHOG_HOST,
    defaults: '2026-01-30',
    person_profiles: 'identified_only',
    persistence: 'memory',
    capture_pageview: true,
    capture_pageleave: true,
    autocapture: false,
    custom_campaign_params: ['utm_id'],
    disable_session_recording: true,
    before_send: dropInAppBrowserNoise,
    loaded: function (posthog) {
      window.namoreAnalyticsConfigured = true;

      posthog.register(attribution);

      // Fires on EVERY page load, not only on UTM-tagged ones. This is the
      // event to use for acquisition reporting.
      posthog.capture('landing_view', attribution);

      // DEPRECATED — kept so the old Pinterest insights keep resolving, but
      // now it only fires when the visit really is Pinterest. Remove once no
      // saved insight references it.
      if (cls.detail === 'pinterest') {
        posthog.capture('pinterest_landing_visit', Object.assign({
          source: utm.utm_source || '',
          medium: utm.utm_medium || '',
          campaign: utm.utm_campaign || '',
          content: utm.utm_content || '',
          term: utm.utm_term || '',
          pin_tracking_id: utm.utm_id || '',
          landing_url: window.location.href,
        }, attribution));
      }
    },
  });

  function bindClicks() {
    function bind(selector, eventName) {
      document.querySelectorAll(selector).forEach(function (link) {
        if (link.dataset.namoreBound === '1') return;
        link.dataset.namoreBound = '1';
        link.addEventListener('click', function () {
          if (!window.posthog || typeof window.posthog.capture !== 'function') return;
          window.posthog.capture(eventName, Object.assign({
            href: link.href,
            link_text: (link.textContent || '').trim().replace(/\s+/g, ' '),
            landing_url: window.location.href,
            cta_location: link.dataset.ctaLocation || '',
            cta_message: link.dataset.ctaMessage || '',
          }, attribution));
        });
      });
    }

    bind('a[href*="apps.apple.com"][href*="id6766572995"]', 'app_store_click');

    // Bind Play by href as well as by data-track. The 15 Astro blog pages
    // build their Play links through PLAY() in src/data/apps-de.ts and never
    // set data-track, so before 2026-08-30 no Play click from the blog was
    // recorded at all.
    bind('a[data-track="google-play-cta"], a[href*="play.google.com"][href*="com.julian.namore"]', 'google_play_click');

    // Old beta event, for archived waitlist links and historical pages.
    bind('a[data-track="android-beta-cta"]', 'android_beta_click');
  }

  document.addEventListener('click', onStoreClick, true);

  function onReady() {
    tagAllStoreLinks();
    bindClicks();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReady);
  } else {
    onReady();
  }
}());
