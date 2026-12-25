/** Everyday items: picture file, name in Hindi and English. The Hindi name goes on the list the way people write it. */
const I = {
  aata: ['atta-rice-dal/aata', 'आटा', 'Aata'], dal: ['atta-rice-dal/arhar-dal', 'अरहर दाल', 'Arhar dal'], chawal: ['atta-rice-dal/chawal', 'चावल', 'Chawal'], poha: ['atta-rice-dal/poha', 'पोहा', 'Poha'],
  tamatar: ['vegetables/tomato', 'टमाटर', 'Tamatar'], pyaz: ['vegetables/onion', 'प्याज़', 'Pyaz'], aloo: ['vegetables/potato', 'आलू', 'Aloo'], mirch: ['vegetables/green-chilli', 'हरी मिर्च', 'Hari mirch'],
  doodh: ['dairy/milk', 'दूध', 'Doodh'], tel: ['oil-ghee/mustard-oil', 'सरसों तेल', 'Sarson tel'], ghee: ['oil-ghee/desi-ghee', 'देसी घी', 'Desi ghee'], haldi: ['spices-masala/turmeric-powder', 'हल्दी', 'Haldi'],
  cheeni: ['sugar-salt/sugar', 'चीनी', 'Cheeni'], chai: ['beverages/tea-leaves', 'चाय पत्ती', 'Chai patti'], biscuit: ['snacks-biscuits/biscuits', 'बिस्कुट', 'Biscuit'], moongfali: ['snacks-biscuits/peanuts', 'मूंगफली', 'Moongfali'],
  sabun: ['personal-care/soap', 'साबुन', 'Sabun'], detergent: ['cleaning/detergent', 'डिटर्जेंट', 'Detergent'], bartan: ['cleaning/dishwash-bar', 'बर्तन बार', 'Bartan bar'], pocha: ['cleaning/floor-cleaner', 'फ़्लोर क्लीनर', 'Floor cleaner'], toilet: ['cleaning/toilet-cleaner', 'टॉयलेट क्लीनर', 'Toilet cleaner'],
};
const SHELF = ['aata', 'doodh', 'tamatar', 'dal', 'tel', 'pyaz', 'cheeni', 'chai', 'chawal', 'sabun'];
const READY = [['Subah ki chai', 'Tea for everyone, with something to dip', ['doodh', 'chai', 'cheeni', 'biscuit']], ['Dal chawal', 'The dinner nobody argues about', ['dal', 'chawal', 'ghee', 'haldi']], ['Poha nashta', 'A quick Sunday breakfast', ['poha', 'pyaz', 'moongfali', 'mirch']], ['Safai ka din', 'Everything for cleaning day', ['detergent', 'bartan', 'pocha', 'toilet']]];
export const pictures = [...new Set([...SHELF, ...READY.flatMap((r) => r[2]), 'aloo'])].map((k) => I[k][0]);
const src = (k) => `/items/${I[k][0].split('/')[1]}.webp`;
const written = (k) => `${I[k][1]} (${I[k][2]})`;

const STAGES = [
  ['Send your order', 'Pick your items in the app, add your address and see the full bill before you order.', 'Order placed', 'Waiting for the store'],
  ['We accept and pack', 'The store checks your order, accepts it and starts packing.', 'Being packed', 'Your items are being picked'],
  ['It leaves the store', 'You get an alert when our delivery person sets off.', 'Out for delivery', 'Please keep your phone on'],
  ['Pay at your door', 'Check your items first, then pay in cash.', 'Delivered', 'Paid ₹310 in cash'],
];
const EXAMPLE = [['aata', '1', '₹42'], ['dal', '1', '₹145'], ['tamatar', '2', '₹60'], ['doodh', '1', '₹63']];

export const home = (s, { app, tiles, phone, whatsapp, questions }) => `
<section class="hero"><div class="wrap">
  <div class="pitch"><h1>Ghar Ka Har Saman, Ab Ghar Tak.</h1>
    <p>From aata to sabun, everything your home needs. Order in the Apna Mart app and pay in cash at your door.</p>
    <form class="find" action="/shop/" role="search"><label class="sr" for="find">What do you need today?</label><input id="find" name="q" type="search" placeholder="Aaj kya chahiye?" autocomplete="off" enterkeyhint="search"><button>Search</button></form>${app(s)}
  </div>
  <div class="parchi"><b lang="hi">घर का सामान</b><ul id="parchi">${['aata', 'dal', 'tamatar', 'doodh', 'sabun'].map((k, i) => `<li style="--i:${i}"><svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M4 13l5 5L21 5"/></svg><span lang="hi">${I[k][1]}</span></li>`).join('')}</ul><a class="write" href="/my-list/" id="parchi-link">Write your own list</a></div>
</div>
<div class="shelf"><div class="wrap"><p id="shelf-hint">Tap an item to write it on your list</p><ul>${SHELF.map((k) => `<li><button type="button" data-item="${written(k)}" aria-pressed="false"><img src="${src(k)}" alt="" width="240" height="240">${I[k][2]}</button></li>`).join('')}</ul></div></div></section>

<section class="today" id="today" hidden><div class="wrap"><dl></dl></div></section>
<section class="news" hidden><div class="wrap" id="banners"></div></section>

<section class="shop"><div class="wrap"><div class="row"><h2>Everything on your monthly list</h2><a href="/shop/">Open the shop</a></div><ul class="tiles bento" id="categories">${tiles}</ul></div></section>

<section class="popular" hidden><div class="wrap"><div class="row"><h2>Popular at the store</h2><a href="/shop/">See all products</a></div><ul class="grid" id="popular"></ul></div></section>

<section class="band"><img src="/dal-jars.webp" alt="Glass jars and steel plates full of dal, peas and namkeen" width="2000" height="1287" loading="lazy"><div class="wrap"><h2>Dal se masale tak, sab ek hi dukaan se.</h2><a class="button" href="/shop/">Dukaan dekho</a></div></section>

<section class="ready"><div class="wrap"><h2>No time to write a list? Take one of ours.</h2>
  <ul>${READY.map(([t, d, items]) => `<li><div class="four">${items.map((k) => `<img src="${src(k)}" alt="" width="240" height="240" loading="lazy">`).join('')}</div><h3>${t}</h3><p>${d}</p><p class="names">${items.map((k) => I[k][2]).join(', ')}</p><button type="button" data-items="${items.map(written).join('|')}">Add these 4</button></li>`).join('')}</ul></div></section>

<section class="journey" id="journey" data-stage="0"><div class="wrap">
  <div><h2>From your phone to your door</h2><ol>${STAGES.map(([t, d], i) => `<li><button type="button" aria-pressed="${i === 0}"><b>${t}</b><span>${d}</span></button></li>`).join('')}</ol><p><a href="/how-to-order/">Delivery charges and cancelling</a></p></div>
  <div class="phone" role="img" aria-label="Example of an order in the Apna Mart app, moving from placed to delivered"><div class="screen"><div class="bar"><img src="/mark.svg" alt="" width="32" height="32"><span>Your order<small>Example</small></span></div>
    <div class="state">${STAGES.map(([, , t, d], i) => `<p data-s="${i}"><b>${t}</b>${d}</p>`).join('')}</div><div class="progress">${STAGES.map(() => '<i></i>').join('')}</div>
    <ul>${EXAMPLE.map(([k, n, p]) => `<li><img src="${src(k)}" alt="" width="240" height="240" loading="lazy"><span>${I[k][2]}<small>x ${n}</small></span>${p}</li>`).join('')}</ul><p class="sum"><span>Total, pay in cash</span>₹310</p></div></div>
</div></section>

<section class="store"><div class="wrap"><div class="photos"><img src="/store.webp" alt="Inside a kirana store" width="1200" height="1600" loading="lazy"><img src="/masala.webp" alt="Sacks of dal, red chillies and whole spices" width="900" height="1201" loading="lazy"></div><div><h2>One store, run by people you can call</h2><p>Apna Mart is the grocery service of Triveni Enterprises. Every item comes from our own store, so there is always one place to ask.</p><ul><li>You see the delivery charge before you order</li><li>We never ask for card or bank details</li><li>The app does not track your location</li></ul><a href="/about/">More about us</a></div></div></section>

<section class="asked"><div class="wrap"><div><h2>Good to know</h2><p><a href="/help/">All questions</a></p></div><div>${questions}</div></div></section>

<section class="last"><div class="wrap"><div><h2>Kuch poochhna hai? Call the store.</h2><p class="reach">${phone(s)}${whatsapp(s)}</p></div><div class="acts"><a class="button" href="/my-list/">Make my list</a>${app(s)}</div></div></section>`;
