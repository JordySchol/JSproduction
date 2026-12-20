/* Privacy gate: fail closed. No external services or analytics before explicit opt-in.
   The GA4 measurement ID is public configuration, never an API secret. */
(() => {
  'use strict';
  const MEASUREMENT_ID = 'G-0GKFVQ17JW';
  const configured = /^G-[A-Z0-9]{4,}$/i.test(MEASUREMENT_ID);
  const KEY = 'jsproduction-privacy-choice';
  const VERSION = '2026-12-20-v2:' + (configured ? MEASUREMENT_ID : 'no-analytics');
  const TTL = 180 * 24 * 60 * 60 * 1000;
  const blank = () => ({decided:false,analytics:false,external:false});
  function decode(raw) {
    try {
      const item = JSON.parse(raw);
      if (!item || item.version !== VERSION || !Number.isFinite(item.at) ||
          item.at > Date.now() || Date.now() - item.at >= TTL ||
          typeof item.analytics !== 'boolean' || typeof item.external !== 'boolean') return blank();
      return {decided:true,analytics:configured && item.analytics,external:item.external};
    } catch (_) { return blank(); }
  }
  function read() {
    try {
      if (sessionStorage.getItem(KEY + '-block') === '1') return blank();
      return decode(localStorage.getItem(KEY));
    } catch (_) { return blank(); }
  }
  let choice = read();
  const gaFlag = 'ga-disable-' + MEASUREMENT_ID;
  const root = document.documentElement;
  const statsPage = /(?:^|\/)visitor-statistics\.html$/.test(location.pathname);
  const allows = kind => kind === 'analytics' ? configured && choice.analytics : kind === 'external' && choice.external;
  function reflect() {
    root.dataset.externalServices = allows('external') ? 'allowed' : 'blocked';
    root.dataset.analyticsConsent = allows('analytics') ? 'allowed' : 'blocked';
    if (configured) window[gaFlag] = !allows('analytics') || statsPage;
  }
  function eraseAnalyticsCookies() {
    try {
      // Only remove this site's own prefixed GA cookies, not other GitHub Pages projects' cookies.
      for (const part of document.cookie.split(';')) {
        const name = part.split('=')[0].trim();
        if (!/^jsproduction_+ga(?:_|$)/i.test(name)) continue;
        for (const path of ['/JSproduction','/JSproduction/','/']) {
          document.cookie = name + '=; Max-Age=0; Path=' + path + '; SameSite=Lax; Secure';
          if (location.hostname === 'jordyschol.com' || location.hostname === 'www.jordyschol.com') document.cookie = name + '=; Max-Age=0; Path=' + path + '; Domain=jordyschol.com; SameSite=Lax; Secure';
        }
      }
    } catch (_) {}
  }
  reflect();
  if (!allows('analytics')) eraseAnalyticsCookies();

  function externalScript(src) {
    const script = document.createElement('script');
    script.async = true; script.src = src; script.referrerPolicy = 'no-referrer';
    document.head.append(script);
  }
  function loadExternal() {
    if (!allows('external')) return;
    // No preconnect, script, remote font, image or badge is requested until consent.
    const fonts = document.createElement('link');
    fonts.rel = 'stylesheet';
    fonts.href = 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap';
    fonts.referrerPolicy = 'no-referrer';
    document.head.append(fonts);
    if (document.querySelector('.__dimensions_badge_embed__')) externalScript('https://integration-badge.dimensions.ai/static/ai/badge.js');
    if (document.querySelector('.altmetric-embed')) externalScript('https://embed.altmetric.com/assets/embed.js');
  }
  function loadAnalytics() {
    if (!allows('analytics') || statsPage) return;
    window[gaFlag] = false;
    window.dataLayer = window.dataLayer || [];
    const gtag = window.gtag = function(){ window.dataLayer.push(arguments); };
    // Basic consent mode: the library itself never loads in the denied state.
    gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    gtag('js',new Date());
    let referringSite = '';
    try { if (document.referrer) referringSite = new URL(document.referrer).origin + '/'; } catch (_) {}
    const campaigns = {};
    const parameters = new URLSearchParams(location.search);
    for (const [param,field] of [['utm_source','campaign_source'],['utm_medium','campaign_medium'],['utm_campaign','campaign_name']]) {
      const value = parameters.get(param);
      if (value && /^[a-zA-Z0-9._-]{1,70}$/.test(value)) campaigns[field] = value;
    }
    gtag('config',MEASUREMENT_ID,{
      ...campaigns,
      allow_google_signals:false,allow_ad_personalization_signals:false,
      cookie_prefix:'jsproduction',cookie_path:location.pathname.startsWith('/JSproduction/') ? '/JSproduction' : '/',cookie_domain:'none',
      cookie_expires:15552000,cookie_flags:'SameSite=Lax;Secure',
      page_location:location.origin + location.pathname,
      page_referrer:referringSite,page_title:document.title
    });
    externalScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(MEASUREMENT_ID));
  }
  let banner, options, analyticsInput, externalInput, status, settingsButton;
  const el = (tag, className, value) => {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (value) n.textContent = value;
    return n;
  };
  const button = (label, className, handler) => {
    const n = el('button',className,label); n.type = 'button'; n.addEventListener('click',handler); return n;
  };
  function commit(analytics,external) {
    const next = {decided:true,analytics:configured && !!analytics,external:!!external};
    try {
      localStorage.setItem(KEY,JSON.stringify({version:VERSION,at:Date.now(),analytics:next.analytics,external:next.external}));
      sessionStorage.removeItem(KEY + '-block');
      const verify = read();
      if (!verify.decided || verify.analytics !== next.analytics || verify.external !== next.external) throw Error('Preference storage is unavailable');
    } catch (_) {
      // If preference storage fails, fail closed, including when withdrawing a previous choice.
      const previouslyAllowed = allows('analytics') || allows('external');
      let blocked = false;
      try { localStorage.removeItem(KEY); blocked = true; } catch (_) {}
      try { sessionStorage.setItem(KEY + '-block','1'); blocked = true; } catch (_) {}
      choice=blank(); reflect(); eraseAnalyticsCookies();
      if (previouslyAllowed && blocked) { location.reload(); return; }
      if (status) status.textContent = previouslyAllowed
        ? 'Preferences could not be saved. Analytics is disabled; close this tab to stop any already loaded external content.'
        : 'Preferences could not be saved. Optional services remain off for this visit.';
      if (banner) banner.hidden = false;
      return;
    }
    const changed = choice.analytics !== next.analytics || choice.external !== next.external;
    choice = next;
    reflect();
    if (!next.analytics) eraseAnalyticsCookies();
    // Reload to discard any third-party code and abort active requests on withdrawal.
    // The next document starts with the newly saved choice.
    if (changed) { location.reload(); return; }
    banner.hidden = true;
    settingsButton.hidden = false;
  }
  function showSettings(customize = true) {
    if (!banner) return;
    analyticsInput.checked = allows('analytics');
    externalInput.checked = allows('external');
    options.hidden = !customize;
    status.textContent = '';
    banner.hidden = false;
    settingsButton.hidden = true;
    if (customize) banner.querySelector('h2')?.focus();
  }
  function installControls() {
    banner = el('section','site-privacy-banner');
    banner.id = 'site-privacy-banner';
    banner.setAttribute('role','region'); banner.setAttribute('aria-labelledby','site-privacy-title');
    banner.hidden = true;
    const headline = el('h2','', 'Your privacy choices'); headline.id = 'site-privacy-title'; headline.tabIndex = -1;
    const description = el('p','', 'This website uses optional visitor analytics and external services. You can accept, reject, or choose which services to allow. The site works without optional cookies.');
    const privacy = el('a','site-privacy-link','Privacy policy'); privacy.href = new URL('privacy.html',document.baseURI).href;
    description.append(' ',privacy,'.');
    const actions = el('div','site-privacy-actions');
    actions.append(button('Reject all','site-privacy-action',()=>commit(false,false)),
      button('Accept all','site-privacy-action site-privacy-primary',()=>commit(true,true)),
      button('Customize','site-privacy-action',()=>showSettings(true)));
    options = el('div','site-privacy-options'); options.hidden = true;
    const row = (label,details,disabled) => {
      const wrapper = el('label','site-privacy-option');
      const input = el('input',''); input.type='checkbox'; input.disabled=disabled;
      const words=el('span',''); words.append(el('strong','',label),el('small','',details));
      wrapper.append(input,words); options.append(wrapper); return input;
    };
    analyticsInput = row('Visitor analytics' + (configured ? '' : ' (not connected yet)'),
      'Cloudflare Web Analytics (cookieless traffic and performance) and Google Analytics 4: approximate country, referral source, page views, sessions and device type. No advertising tracking.',!configured);
    externalInput = row('External services','Dimensions and Altmetric badges, live DOI metadata and abstracts, publisher figures, fonts, profile icons, embedded YouTube playback and requested Google sign-in for private visitor reports.',false);
    options.append(button('Save preferences','site-privacy-action site-privacy-primary',()=>commit(analyticsInput.checked,externalInput.checked)));
    status = el('p','site-privacy-status'); status.setAttribute('role','status');
    banner.append(headline,description,actions,options,status);
    document.body.append(banner);
    settingsButton = button('Cookie settings','site-privacy-settings',()=>showSettings(true));
    settingsButton.setAttribute('aria-controls',banner.id);
    const footer = document.querySelector('.footer-legal') || document.querySelector('.impact-footer');
    if (footer) { settingsButton.classList.add('site-privacy-inline'); footer.append(settingsButton); }
    else document.body.append(settingsButton);
    document.querySelectorAll('[data-privacy-settings]').forEach(n=>n.addEventListener('click',()=>showSettings(true)));
    document.querySelectorAll('[data-analytics-status]').forEach(n=>n.textContent=configured?'Measurement configured; reports require your Google account.':'Analytics is not connected yet. Add the GA4 Measurement ID to start collecting consented traffic.');
    if (!choice.decided) showSettings(false);
  }
  window.SitePrivacy = Object.freeze({allows,configured,openSettings:()=>showSettings(true)});
  window.addEventListener('storage',event=>{
    if (event.key !== KEY && event.key !== null) return;
    const next = read();
    if (next.analytics !== choice.analytics || next.external !== choice.external || next.decided !== choice.decided) {
      choice=next;reflect();if(!allows('analytics'))eraseAnalyticsCookies();location.reload();
    }
  });
  const ready = () => { installControls(); loadExternal();
    const beaconToken = ''; // Public Web Analytics beacon token only
    if (allows('analytics') && !statsPage && location.hostname === 'jordyschol.com' && /^[a-f0-9]{32}$/i.test(beaconToken)) {
      const beacon = document.createElement('script');
      beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
      beacon.dataset.cfBeacon = JSON.stringify({token:beaconToken});
      beacon.defer = true;
      document.head.append(beacon);
    }
    loadAnalytics(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',ready,{once:true}); else ready();
})();
