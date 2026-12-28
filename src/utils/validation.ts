const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) {
    return 'Email address is required.';
  }
  if (trimmed.length > 160 || !EMAIL_REGEX.test(trimmed)) {
    return 'Enter a valid email address.';
  }
  return null;
}

export function validatePassword(password: string, isSignup = false): string | null {
  if (!password) {
    return 'Password is required.';
  }
  if (isSignup && password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  return null;
}

export function validateName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 2) {
    return 'Name must be at least 2 characters.';
  }
  if (trimmed.length > 80) {
    return 'Name must be 80 characters or fewer.';
  }
  return null;
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeSvgMarkup(rawSvg: string): string {
  const trimmed = rawSvg.trim();
  const start = trimmed.indexOf('<svg');
  const end = trimmed.lastIndexOf('</svg>');
  if (start === -1 || end === -1 || end <= start) {
    return '';
  }

  let svg = trimmed.slice(start, end + 6);

  // Strip dangerous elements
  svg = svg.replace(/<(script|foreignObject|iframe|object|embed|audio|video|link|meta|style)[\s\S]*?<\/\1>/gi, '');
  svg = svg.replace(/<(script|foreignObject|iframe|object|embed|audio|video|link|meta|style|image)[^>]*\/?>/gi, '');

  // Strip event handlers
  svg = svg.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Strip external or scriptable href/xlink:href attributes (allow internal #fragment refs for gradients)
  svg = svg.replace(/\s+(?:xlink:)?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (_match, d1, d2, d3) => {
    const value = String(d1 ?? d2 ?? d3 ?? '').trim();
    if (value.startsWith('#')) {
      return ` href="${value}"`;
    }
    return '';
  });

  // Strip javascript: / data: inside url(...) or attributes
  svg = svg.replace(/javascript\s*:/gi, '');
  svg = svg.replace(/data\s*:\s*text\/html/gi, '');
  svg = svg.replace(/url\s*\(\s*['"]?\s*(?!#)[^)]*\)/gi, 'none');

  // Ensure xmlns exists so data URI renders cleanly in <img> tags
  if (!/xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(svg)) {
    svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  return svg;
}

export function svgToDataUrl(svg: string): string {
  const safe = sanitizeSvgMarkup(svg);
  if (!safe) return '';
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safe)}`;
}
