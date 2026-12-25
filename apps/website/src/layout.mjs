const NAV = [['/shop/', 'Shop'], ['/how-to-order/', 'How to order'], ['/about/', 'About'], ['/help/', 'Help'], ['/contact/', 'Contact']];
const LEGAL = [['/privacy/', 'Privacy policy'], ['/terms/', 'Terms'], ['/cancellation/', 'Cancellations and refunds'], ['/delete-account/', 'Delete your account']];
const links = (list, current) => list.map(([h, t]) => `<a href="${h}"${h === current ? ' aria-current="page"' : ''}>${t}</a>`).join('');

export const layout = (s, p) => `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${p.title}</title>
<meta name="description" content="${p.description}">
<meta name="theme-color" content="#14532D">
<meta property="og:title" content="${p.title}"><meta property="og:description" content="${p.description}"><meta property="og:type" content="website">
${s.domain && p.path !== '/404' ? `<link rel="canonical" href="https://${s.domain}${p.path}"><meta property="og:url" content="https://${s.domain}${p.path}"><meta property="og:image" content="https://${s.domain}/share.jpg">` : ''}
<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/mark.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/poppins-700.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">
<script type="module" src="/main.js"></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap"><a href="/" class="logo"><img src="/logo-horizontal.svg" alt="Apna Mart by Triveni Enterprises, home" width="164" height="50"></a><nav aria-label="Main" class="wide">${links(NAV, p.path)}</nav><a class="mine" href="/my-list/"${p.path === '/my-list/' ? ' aria-current="page"' : ''}>My list <span data-count></span></a><details class="menu"><summary>Menu</summary><nav aria-label="Main, small screens">${links(NAV, p.path)}</nav></details></div></header>
<main id="main">${p.body}</main>
<footer><div class="wrap">
<div><img src="/logo-horizontal-white.svg" alt="Apna Mart by Triveni Enterprises" width="180" height="55"><p>${s.show('legalName', 'Legal business name')}<br>${s.show('address', 'Business address')}</p><p id="hours" hidden></p></div>
<nav aria-label="Pages">${links([...NAV, ['/my-list/', 'My list']], p.path)}</nav>
<nav aria-label="Policies">${links(LEGAL, p.path)}</nav>
</div></footer>
<dialog id="product" aria-label="Product" closedby="any"></dialog><div id="say" role="status"></div>
</body>
</html>
`;
