declare module '*.css';
declare module '*.wav' { const source: number; export default source; }
declare module '*.png' { const source: import('react-native').ImageSourcePropType; export default source; }
