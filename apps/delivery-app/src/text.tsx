import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { OrderStatus } from '@apna-mart/shared-types';

const EN = {
  welcome: 'Delivery login', loginHint: 'Use the number and password the store gave you.', phone: 'Mobile number', password: 'Password', login: 'Log in', show: 'Show password', hide: 'Hide password', noAccount: 'No account? Ask the store to create one.', forgot: 'Forgot your password? The store can set a new one.', needBoth: 'Enter your number and password',
  home: 'Home', orders: 'Orders', history: 'History', profile: 'Profile', hello: 'Namaste', cashToday: 'Cash collected today', from: 'from', order1: 'order', orderN: 'orders', assigned: 'Given today', pickups: 'To pick up', onWay: 'On the way', done: 'Delivered today', failed: 'Failed today',
  next: 'Do this next', allDone: 'No deliveries right now', allDoneText: 'New orders appear here on their own.', all: 'All', call: 'Call', open: 'Open order', near: 'Near', collect: 'Collect in cash', collected: 'Cash collected', noCash: 'No cash to collect', givenAt: 'Given', items: 'Items', address: 'Deliver to', customerSays: 'Customer says', storeSays: 'Store says', bill: 'Bill', subtotal: 'Items', delivery: 'Delivery', free: 'Free', discount: 'Coupon discount', total: 'Total', progress: 'Progress',
  pickup: 'I picked it up', pickupAsk: 'Picked up from the store?', pickupText: 'The customer is told you are on the way.', yesPickup: 'Yes, I am leaving', deliver: 'Delivered', deliverAsk: 'Take the cash first', tookCash: 'I have taken this amount in cash', confirmDeliver: 'Mark delivered', cannot: 'Could not deliver', why: 'Why could you not deliver?', other: 'Other reason', writeWhy: 'Write the reason', send: 'Report to store', back: 'Go back',
  r1: 'Customer did not answer', r2: 'Nobody at home', r3: 'Address not found', r4: 'Customer refused the order', r5: 'Customer did not have cash',
  noHistory: 'Nothing on these dates', deliveredTab: 'Delivered', failedTab: 'Failed', day: 'One day', week: '7 days', month: '30 days', ever: 'All time', prev: 'Previous day', nextDay: 'Next day', today: 'Today', yesterday: 'Yesterday', cashFor: 'Cash collected', byDay: 'Cash by day',
  testRing: 'Test the ringtone', alerts: 'Alerts', noAlerts: 'No alerts yet', language: 'Language', changePw: 'Change password', currentPw: 'Current password', newPw: 'New password', pwRule: 'At least 8 characters, with a letter and a number', save: 'Save', saved: 'Password changed', logout: 'Log out', logoutAsk: 'Log out of this phone?', logoutText: 'You will not get new orders on this phone until you log in again.', callStore: 'Call the store', pushOff: 'Alerts are off on this phone', pushOffText: 'Turn on notifications in phone settings to hear about new orders.', settings: 'Open settings',
  offline: 'No internet. Showing the last saved orders.', retry: 'Try again', loadFail: 'This did not load', newOrder: 'New delivery', newOrderText: 'A new order is waiting for pickup.', loadMore: 'Show more', noDial: 'This phone cannot make calls. The number is',
};
type Key = keyof typeof EN;
const HI: Record<Key, string> = {
  welcome: 'डिलीवरी लॉगिन', loginHint: 'दुकान से मिला नंबर और पासवर्ड डालें।', phone: 'मोबाइल नंबर', password: 'पासवर्ड', login: 'लॉगिन करें', show: 'पासवर्ड दिखाएँ', hide: 'पासवर्ड छिपाएँ', noAccount: 'अकाउंट नहीं है? दुकान से बनवाएँ।', forgot: 'पासवर्ड भूल गए? दुकान नया पासवर्ड दे सकती है।', needBoth: 'नंबर और पासवर्ड डालें',
  home: 'होम', orders: 'ऑर्डर', history: 'पुराने', profile: 'प्रोफ़ाइल', hello: 'नमस्ते', cashToday: 'आज लिया गया कैश', from: 'कुल', order1: 'ऑर्डर', orderN: 'ऑर्डर', assigned: 'आज मिले', pickups: 'दुकान से लेने हैं', onWay: 'रास्ते में', done: 'आज पहुँचाए', failed: 'आज नहीं पहुँचे',
  next: 'अब यह करें', allDone: 'अभी कोई डिलीवरी नहीं', allDoneText: 'नए ऑर्डर यहाँ अपने आप आएँगे।', all: 'सभी', call: 'कॉल करें', open: 'ऑर्डर खोलें', near: 'पास में', collect: 'कैश लेना है', collected: 'कैश मिल गया', noCash: 'कैश नहीं लेना है', givenAt: 'मिला', items: 'सामान', address: 'यहाँ पहुँचाएँ', customerSays: 'ग्राहक का संदेश', storeSays: 'दुकान का संदेश', bill: 'बिल', subtotal: 'सामान', delivery: 'डिलीवरी', free: 'मुफ़्त', discount: 'कूपन की छूट', total: 'कुल', progress: 'अब तक',
  pickup: 'सामान ले लिया', pickupAsk: 'दुकान से सामान ले लिया?', pickupText: 'ग्राहक को बताया जाएगा कि आप निकल चुके हैं।', yesPickup: 'हाँ, निकल रहा हूँ', deliver: 'पहुँचा दिया', deliverAsk: 'पहले कैश लें', tookCash: 'मैंने इतना कैश ले लिया है', confirmDeliver: 'डिलीवर हो गया', cannot: 'नहीं पहुँचा सके', why: 'क्यों नहीं पहुँचा सके?', other: 'दूसरा कारण', writeWhy: 'कारण लिखें', send: 'दुकान को बताएँ', back: 'वापस जाएँ',
  r1: 'ग्राहक ने फ़ोन नहीं उठाया', r2: 'घर पर कोई नहीं था', r3: 'पता नहीं मिला', r4: 'ग्राहक ने ऑर्डर लेने से मना किया', r5: 'ग्राहक के पास कैश नहीं था',
  noHistory: 'इन तारीखों में कुछ नहीं', deliveredTab: 'पहुँचाए', failedTab: 'नहीं पहुँचे', day: 'एक दिन', week: '7 दिन', month: '30 दिन', ever: 'सभी', prev: 'पिछला दिन', nextDay: 'अगला दिन', today: 'आज', yesterday: 'कल', cashFor: 'लिया गया कैश', byDay: 'दिन के हिसाब से कैश',
  testRing: 'घंटी बजाकर देखें', alerts: 'सूचनाएँ', noAlerts: 'अभी कोई सूचना नहीं', language: 'भाषा', changePw: 'पासवर्ड बदलें', currentPw: 'अभी का पासवर्ड', newPw: 'नया पासवर्ड', pwRule: 'कम से कम 8 अक्षर, एक अक्षर और एक अंक', save: 'सेव करें', saved: 'पासवर्ड बदल गया', logout: 'लॉग आउट', logoutAsk: 'इस फ़ोन से लॉग आउट करें?', logoutText: 'दोबारा लॉगिन करने तक इस फ़ोन पर नए ऑर्डर नहीं आएँगे।', callStore: 'दुकान को कॉल करें', pushOff: 'इस फ़ोन पर सूचनाएँ बंद हैं', pushOffText: 'नए ऑर्डर की सूचना के लिए फ़ोन की सेटिंग में नोटिफ़िकेशन चालू करें।', settings: 'सेटिंग खोलें',
  offline: 'इंटरनेट नहीं है। पिछले सेव ऑर्डर दिख रहे हैं।', retry: 'फिर कोशिश करें', loadFail: 'यह नहीं खुला', newOrder: 'नई डिलीवरी', newOrderText: 'दुकान से एक नया ऑर्डर लेना है।', loadMore: 'और दिखाएँ', noDial: 'इस फ़ोन से कॉल नहीं हो सकता। नंबर है',
};
const STATUS: Record<'en' | 'hi', Partial<Record<OrderStatus, string>>> = {
  en: { PLACED: 'Placed', ACCEPTED: 'Accepted', PREPARING: 'Packing', READY_FOR_DELIVERY: 'Packed', ASSIGNED: 'Pick up from store', OUT_FOR_DELIVERY: 'On the way', DELIVERED: 'Delivered', DELIVERY_FAILED: 'Not delivered', CANCELLED: 'Cancelled' },
  hi: { PLACED: 'ऑर्डर आया', ACCEPTED: 'मंज़ूर', PREPARING: 'पैक हो रहा है', READY_FOR_DELIVERY: 'पैक हो गया', ASSIGNED: 'दुकान से लेना है', OUT_FOR_DELIVERY: 'रास्ते में', DELIVERED: 'पहुँचा दिया', DELIVERY_FAILED: 'नहीं पहुँचा', CANCELLED: 'रद्द' },
};
type Lang = 'en' | 'hi';
const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'en', setLang: () => {} });
export function TextProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>('en');
  useEffect(() => { void AsyncStorage.getItem('language').then((l) => { if (l === 'hi') set('hi'); }); }, []);
  return <Ctx.Provider value={{ lang, setLang: (l) => { set(l); void AsyncStorage.setItem('language', l); } }}>{children}</Ctx.Provider>;
}
export function useText() {
  const { lang, setLang } = useContext(Ctx);
  return { lang, setLang, t: (k: Key) => (lang === 'hi' ? HI : EN)[k], status: (s: OrderStatus) => STATUS[lang][s] ?? s, count: (n: number) => `${n} ${(lang === 'hi' ? HI : EN)[n === 1 ? 'order1' : 'orderN']}` };
}
