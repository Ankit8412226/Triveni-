import { home } from './home.mjs';

const CATEGORIES = [['vegetables', 'Vegetables'], ['fruits', 'Fruits'], ['atta-rice-dal', 'Atta, rice and dal'], ['dairy', 'Dairy'], ['oil-ghee', 'Oil and ghee'], ['spices-masala', 'Spices and masala'], ['sugar-salt', 'Sugar and salt'], ['snacks-biscuits', 'Snacks and biscuits'], ['beverages', 'Beverages'], ['personal-care', 'Personal care'], ['cleaning', 'Cleaning'], ['household', 'Household']];

const phone = (s) => (s.phone ? `<a href="tel:+91${s.phone}">+91 ${s.phone.slice(0, 5)} ${s.phone.slice(5)}</a>` : s.show('phone', 'Business phone'));
const email = (s) => (s.email ? `<a href="mailto:${s.email}">${s.email}</a>` : s.show('email', 'Business email'));
const whatsapp = (s) => (s.whatsapp ? `<a href="https://wa.me/91${s.whatsapp}">WhatsApp +91 ${s.whatsapp.slice(0, 5)} ${s.whatsapp.slice(5)}</a>` : '');
const date = (s) => new Date(s.policiesUpdated).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const business = (s) => s.show('legalName', 'Legal business name');

const app = (s) => (s.playStoreUrl ? `<a class="button" href="${s.playStoreUrl}">Get the app on Google Play</a>` : '<p class="soon">The Apna Mart app is coming soon to Google Play.</p>');
const tiles = CATEGORIES.map(([f, n]) => `<li><a href="/shop/"><img src="/categories/${f}.webp" alt="" width="300" height="300" loading="lazy">${n}</a></li>`).join('');
const STEPS = [['Make your list', 'Pick your items and quantities in the app, and add your delivery address.'], ['See the full amount first', 'Item prices, delivery charge and total are shown before you place the order.'], ['We accept and pack', 'The store checks your order, accepts it and packs it.'], ['Pay at your door', 'Our delivery person brings your order. Check it, then pay in cash.']];
const steps = `<ol class="steps">${STEPS.map(([t, d]) => `<li><h3>${t}</h3><p>${d}</p></li>`).join('')}</ol>`;

const shop = (s) => `<div class="wrap shop-page"><h1>Shop</h1>
<div id="shop-app" hidden><div class="tools"><label><span class="sr">Search products</span><input id="q" type="search" placeholder="Search aata, आटा, tamatar" autocomplete="off"></label><label><span class="sr">Sort</span><select id="sort"><option value="">Sort by</option><option value="price_asc">Price, low to high</option><option value="price_desc">Price, high to low</option><option value="name">Name</option></select></label></div>
<div id="chips" role="group" aria-label="Category"></div><p id="shop-status" role="status"></p><ul class="grid" id="grid"></ul><button type="button" class="button dark" id="more" hidden>Show more</button></div>
<div id="shop-offline"><p class="lead">These are the things we sell. For today's prices, call the store on ${phone(s)}.</p><ul class="tiles still">${CATEGORIES.map(([f, n]) => `<li><img src="/categories/${f}.webp" alt="" width="300" height="300" loading="lazy">${n}</li>`).join('')}</ul></div></div>`;

const myList = (s) => `<div class="wrap list-page"><div class="side"><h1>My list</h1><p class="lead">Write down what your home needs. Add items from the <a href="/shop/">shop</a> or type your own, then share it with your family or print it.</p><p class="note">The list stays in this browser. It is not an order: orders are placed in the app.</p>${app(s)}</div>
<div class="paper"><h2 lang="hi">घर का सामान</h2><ul id="my-list"></ul><p id="list-empty">Your list is empty.</p>
<form id="add-own"><label class="sr" for="own">Item</label><input id="own" maxlength="60" placeholder="Type an item, like Aata 5 kg" autocomplete="off" enterkeyhint="done"><button>Add</button></form><p id="list-total" role="status"></p>
<div id="list-tools" hidden><button type="button" class="button dark" id="share">Share list</button><button type="button" id="print">Print</button><button type="button" id="clear">Clear</button></div></div></div>`;

const how = (s) => `<div class="wrap how-page"><h1>How to order</h1><p class="lead">Four steps, and you can follow each one in the app.</p>${steps}${app(s)}</div>
<section class="bill" id="bill" hidden><div class="wrap"><div><h2>What will delivery cost?</h2><p>Slide to the value of your items. These are the store's charges today.</p><label>Value of items<input type="range" min="50" max="2000" step="10" value="300"></label></div><div><dl id="bill-out"></dl><p id="bill-tip" role="status"></p></div></div></section>
<div class="wrap how-page"><h2>Changed your mind?</h2><table><thead><tr><th scope="col">Your order is</th><th scope="col">Can you cancel?</th></tr></thead><tbody><tr><td>Placed, not yet accepted</td><td>Yes, yourself in the app</td></tr><tr><td>Accepted or being packed</td><td>Send a request in the app. The store decides</td></tr><tr><td>Out for delivery</td><td>Not in the app. Please call the store</td></tr></tbody></table><p><a href="/cancellation/">Full cancellation and refund policy</a></p></div>`;

const about = (s) => `<div class="wrap about-page"><div class="about-top"><div><h1>One store, run by people you can call.</h1><p class="lead">Apna Mart is the grocery service of Triveni Enterprises. It brings the monthly ration, the daily vegetables and the small things in between to your home.</p></div><div class="photos"><img src="/store.webp" alt="Inside a kirana store" width="1200" height="1600"><img src="/masala.webp" alt="Sacks of dal, red chillies and whole spices" width="900" height="1201"></div></div>
<h2>What you can expect</h2><div class="cols"><div><h3>One seller</h3><p>Every item comes from our own store, so there is one place to ask if something is wrong.</p></div><div><h3>A clear bill</h3><p>You see the delivery charge and the total before you order.</p></div><div><h3>Cash at the door</h3><p>We do not ask for card or bank details.</p></div><div><h3>Your location stays private</h3><p>You type your address. The app does not track your phone.</p></div></div>
<dl class="facts"><div><dt>Business</dt><dd>${business(s)}</dd></div><div><dt>Address</dt><dd>${s.show('address', 'Business address')}</dd></div>${s.deliveryArea ? `<div><dt>We deliver to</dt><dd>${s.deliveryArea}</dd></div>` : ''}</dl></div>`;

const QA = [
  ['Ordering', [['How do I place an order?', 'Orders are placed in the Apna Mart app. On this website you can look at products and make a list.'], ['Can I pay by UPI or card?', 'Not at the moment. You pay in cash when the order reaches you.'], ['Is there a smallest order?', 'If the store has set one, the app tells you before you order. You can also see today\'s delivery charges on the <a href="/how-to-order/">How to order</a> page.'], ['Will the price change after I order?', 'No. The price at the time of ordering stays the same for that order.']]],
  ['Delivery', [['How will I know where my order is?', 'The app shows each stage: accepted, being packed, out for delivery and delivered.'], ['What if I am not at home?', 'The delivery person will report that they could not deliver. The store may try again or cancel the order, so please keep your phone on.'], ['Something is missing or damaged. What should I do?', 'Check your items before you pay and tell the delivery person. You can also call the store with your order number.']]],
  ['Your account', [['I forgot my password.', 'Call the store from your registered number. After checking that it is you, they give you a temporary password, and you choose a new one.'], ['How do I stop offer messages?', 'Turn off offers in the app. You will still get messages about your own orders.'], ['How do I delete my account?', 'Use the app or contact us. The steps are on the <a href="/delete-account/">Delete your account</a> page.']]],
];
const help = (s) => `<div class="wrap help-page"><h1>Help</h1>${QA.map(([t, q]) => `<section><h2>${t}</h2><div>${q.map(([a, b]) => `<details><summary>${a}</summary><p>${b}</p></details>`).join('')}</div></section>`).join('')}<section><h2>Still stuck?</h2><div><p>Phone: ${phone(s)}<br>Email: ${email(s)}</p></div></section></div>`;

const doc = (title, intro, body) => `<article class="doc wrap"><h1>${title}</h1>${intro ? `<p class="lead">${intro}</p>` : ''}${body}</article>`;
const reach = (s) => `<p>Phone: ${phone(s)}<br>Email: ${email(s)}${s.whatsapp ? `<br>${whatsapp(s)}` : ''}</p>`;

const contact = (s) => doc('Contact us', 'Questions about an order, a product or your account? Speak to the store.', `
<dl class="facts"><div><dt>Phone</dt><dd>${phone(s)}</dd></div>${s.whatsapp ? `<div><dt>WhatsApp</dt><dd>${whatsapp(s)}</dd></div>` : ''}<div><dt>Email</dt><dd>${email(s)}</dd></div>
<div><dt>Business</dt><dd>${business(s)}<br>Apna Mart is the grocery service of Triveni Enterprises.</dd></div><div><dt>Address</dt><dd>${s.show('address', 'Business address')}</dd></div>
${s.openingHours ? `<div><dt>Opening hours</dt><dd>${s.openingHours}</dd></div>` : ''}${s.deliveryArea ? `<div><dt>We deliver to</dt><dd>${s.deliveryArea}</dd></div>` : ''}${s.grievanceOfficer ? `<div><dt>Complaints</dt><dd>${s.grievanceOfficer}</dd></div>` : ''}</dl>
<p>Please have your order number ready. It starts with AM and is shown in the app under your orders.</p>`);

const privacy = (s) => doc('Privacy policy', `Last updated ${date(s)}. This policy covers the Apna Mart customer app and this website, run by ${business(s)}.`, `
<h2>What we collect</h2><ul><li><strong>Your account:</strong> name, mobile number and password. The password is stored only in a scrambled (hashed) form that we cannot read.</li><li><strong>Delivery addresses:</strong> the name, phone number and address you type in, and any directions you add.</li><li><strong>Orders:</strong> the items, amounts, messages to the store, delivery status and cash payment record.</li><li><strong>Notifications:</strong> if you allow them, a code that lets us send alerts to your phone, and the messages we sent you.</li><li><strong>Technical records:</strong> our servers may briefly process your internet address to keep the service secure and working.</li></ul>
<h2>What stays on your device</h2><p>The shopping list you make on this website is saved only in your browser. We do not receive it.</p>
<h2>What we do not collect</h2><p>The app does not ask for your phone's location, contacts, or card and bank details. This website has no advertising or tracking cookies.</p>
<h2>How we use it</h2><ul><li>To take, pack and deliver your orders, and call you about them</li><li>To send order updates</li><li>To send offers, only if you agree. You can turn offers off in the app at any time</li><li>To keep accounts, answer complaints and prevent misuse</li></ul>
<h2>Who can see it</h2><p>We do not sell your data. Our store staff see what they need to run the service. Our delivery person sees the name, phone number, address and items for orders given to them. Companies that host our systems and deliver phone notifications (Expo and Google) process data for us. We may also share data when the law requires it.</p>
<h2>How long we keep it</h2><p>We keep your account until you ask us to delete it. Order records, including the name, phone number and address used for the delivery, are kept after that for as long as we need them for accounts, tax and disputes.</p>
<h2>Security</h2><p>Published versions of our app and website send data over an encrypted connection, and only authorised people can open customer records. No system is perfectly secure, so please use a password you do not use elsewhere.</p>
<h2>Your choices</h2><p>You can see and correct your details in the app, withdraw your consent to offers, and <a href="/delete-account/">ask us to delete your account</a>. You can also contact us to ask what we hold about you or to make a complaint.</p>
<h2>Children</h2><p>The service is meant for adults. We do not knowingly open accounts for anyone under 18.</p>
<h2>Changes</h2><p>If this policy changes, we will update this page and the date at the top.</p>
<h2>Contact</h2>${reach(s)}<p>${business(s)}<br>${s.show('address', 'Business address')}</p>${s.grievanceOfficer ? `<p>Complaints: ${s.grievanceOfficer}</p>` : ''}`);

const terms = (s) => doc('Terms and conditions', `Last updated ${date(s)}. These terms apply when you use Apna Mart, run by ${business(s)}.`, `
<h2>Your account</h2><p>You must be 18 or older. Give a correct name, mobile number and address, and keep your password private. Tell us if you think someone else is using your account.</p>
<h2>Orders</h2><p>Placing an order is a request to buy. The order is agreed when the store accepts it. We may decline an order, for example if an item is not available, we do not deliver to your address, or we cannot reach you. We tell you the reason in the app.</p>
<h2>Prices and payment</h2><p>Prices are in Indian rupees. The total, including any delivery charge, is shown before you order. A later price change does not affect an order you have already placed. We accept cash on delivery only.</p>
<h2>Delivery</h2><p>Delivery times are estimates. Please be available at the address and phone number you gave. If we cannot deliver, we may try again or cancel the order.</p>
<h2>Products</h2><p>Pictures are illustrations, and the item you receive may look different. Check labels for ingredients, allergens and dates before use.</p>
<h2>Fair use</h2><p>We may block an account used for false orders, abuse or attempts to harm the service.</p>
<h2>Your legal rights</h2><p>Nothing here takes away rights you have as a consumer under Indian law, which governs these terms.</p>
<h2>Contact</h2>${reach(s)}`);

const cancellation = (s) => doc('Cancellations and refunds', `Last updated ${date(s)}.`, `
<h2>Cancelling an order</h2><ul><li><strong>Before the store accepts it:</strong> cancel it yourself in the app.</li><li><strong>After it is accepted:</strong> send a cancellation request in the app. The store will approve or decline it.</li><li><strong>Once it is out for delivery:</strong> it can no longer be cancelled in the app. Please call the store.</li></ul>
<p>There is no cancellation fee.</p>
<h2>If we cancel</h2><p>The store may reject or cancel an order, for example when an item is not available. You will see the reason in the app and pay nothing.</p>
<h2>Refunds</h2><p>You pay only in cash at delivery, so a cancelled order has nothing to refund. Please check your items before you pay. If something is missing, wrong or damaged, tell the delivery person straight away or contact the store with your order number.</p>
<h2>Contact</h2>${reach(s)}`);

const remove = (s) => doc('Delete your account', `How to delete your Apna Mart account, run by ${business(s)}, and the data linked to it.`, `
<h2>In the app</h2><p>Open the Apna Mart app, go to your profile and choose <strong>Delete account</strong>.</p>
<h2>Without the app</h2><p>Contact us from your registered mobile number, or email us with that number and the words "Delete my account". We will call the number to make sure the request is really yours.</p>${reach(s)}
<h2>What is deleted</h2><p>Your name, mobile number, password, saved addresses, cart, notifications and phone alert code.</p>
<h2>What is kept</h2><p>Records of past orders, including the name, phone number and address used for each delivery. We keep them only for as long as we need them for accounts, tax and disputes.</p>
<h2>How long it takes</h2><p>We complete requests within ${s.deletionDays} days. Any order in progress must be delivered or cancelled first. Deletion cannot be undone.</p>`);

export const pages = (s) => [
  { path: '/', title: 'Apna Mart: groceries delivered to your home', description: 'Order atta, dal, vegetables, milk and household items from Apna Mart by Triveni Enterprises. Pay in cash on delivery.', body: home(s, { app, tiles, phone, whatsapp, questions: [QA[0][1][0], QA[0][1][1], QA[1][1][1], QA[1][1][2]].map(([q, r]) => `<details><summary>${q}</summary><p>${r}</p></details>`).join('') }) },
  { path: '/shop/', title: 'Shop groceries | Apna Mart', description: 'See products and prices at Apna Mart: atta, dal, vegetables, fruits, dairy and household items.', body: shop(s) },
  { path: '/my-list/', title: 'My shopping list | Apna Mart', description: 'Make a grocery list, share it with your family or print it.', body: myList(s) },
  { path: '/how-to-order/', title: 'How to order | Apna Mart', description: 'Ordering, delivery charges and cancelling at Apna Mart.', body: how(s) },
  { path: '/about/', title: 'About Apna Mart', description: 'Apna Mart is the grocery service of Triveni Enterprises.', body: about(s) },
  { path: '/help/', title: 'Help | Apna Mart', description: 'Answers about ordering, delivery and your Apna Mart account.', body: help(s) },
  { path: '/contact/', title: 'Contact Apna Mart', description: 'Phone, email and address of Apna Mart by Triveni Enterprises.', body: contact(s) },
  { path: '/privacy/', title: 'Privacy policy | Apna Mart', description: 'What data Apna Mart collects, why, and how to have it deleted.', body: privacy(s) },
  { path: '/terms/', title: 'Terms and conditions | Apna Mart', description: 'The terms for ordering from Apna Mart.', body: terms(s) },
  { path: '/cancellation/', title: 'Cancellations and refunds | Apna Mart', description: 'How to cancel an Apna Mart order and what to do if something is wrong.', body: cancellation(s) },
  { path: '/delete-account/', title: 'Delete your account | Apna Mart', description: 'How to delete your Apna Mart account and data.', body: remove(s) },
  { path: '/404', title: 'Page not found | Apna Mart', description: 'This page does not exist.', body: doc('This page does not exist', '', '<p><a class="button dark" href="/">Go to the home page</a></p>') },
];
