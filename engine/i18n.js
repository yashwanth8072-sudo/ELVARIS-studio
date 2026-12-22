// Words the engine itself puts on screen.
export const WORDS = {
  en: { subscribe: 'SUBSCRIBE', subscribed: 'SUBSCRIBED', share: 'Like, share and stay curious', winner: 'WINNER', chapter: 'CHAPTER', outOf: (a, b) => `${a} in ${b}` },
  hi: { subscribe: 'सब्सक्राइब करें', subscribed: 'सब्सक्राइब किया', share: 'लाइक और शेयर करें', winner: 'विजेता', chapter: 'भाग', outOf: (a, b) => `${b} में ${a}` },
  es: { subscribe: 'SUSCRÍBETE', subscribed: 'SUSCRITO', share: 'Dale like y comparte', winner: 'GANADOR', chapter: 'CAPÍTULO', outOf: (a, b) => `${a} de ${b}` },
  fr: { subscribe: "S'ABONNER", subscribed: 'ABONNÉ', share: 'Aimez et partagez', winner: 'GAGNANT', chapter: 'CHAPITRE', outOf: (a, b) => `${a} sur ${b}` },
  it: { subscribe: 'ISCRIVITI', subscribed: 'ISCRITTO', share: 'Metti like e condividi', winner: 'VINCE', chapter: 'CAPITOLO', outOf: (a, b) => `${a} su ${b}` },
  pt: { subscribe: 'INSCREVA-SE', subscribed: 'INSCRITO', share: 'Curta e compartilhe', winner: 'VENCEDOR', chapter: 'CAPÍTULO', outOf: (a, b) => `${a} em ${b}` },
};
