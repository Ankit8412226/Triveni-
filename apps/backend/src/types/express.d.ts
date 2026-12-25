import 'http';
declare module 'http' { interface IncomingMessage { id?: unknown } }
export {};
