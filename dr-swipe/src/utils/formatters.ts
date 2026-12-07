import type { BossQuestion, Card } from '../types/game';
import { splitSignature } from './dialogEngine';

/**
 * Creates contextual feedback comments based on whether the decision was correct or wrong.
 * Implements the "Institución de Salud Verde" tone: specific, dry, clinical, not moralizing.
 *
 * The error prefix is derived from the card itself (expected_action / safety_flags),
 * never from keywords in the comment: "DATO CLAVE OMITIDO" only makes sense when the
 * player discarded a `keep` card, and "DESCARTE RECOMENDADO" when they hoarded a `discard`.
 */
export const cleanMentorComment = (comment: string | undefined, isCorrect: boolean, card?: Pick<Card, 'expected_action' | 'safety_flags'>): string => {
  if (!comment) return isCorrect ? "Decisión oportuna." : "Esta decisión no sostiene. Revísala antes de cerrar el caso.";

  // Strip only a mentor signature ("Castillo: …"). A colon inside the
  // reasoning itself ("Hipotensión y taquicardia …: descomprime") is content.
  let clean = splitSignature(comment).text;
  
  // Remove surrounding quotes
  clean = clean.replace(/^"|"$/g, '').trim();

  // Some comments are quips that only make sense after a mistake ("¿Omites
  // el dato clave? Espero que tengas un buen abogado…"). There is one comment
  // per card for both outcomes, so on a correct swipe they read as a scolding.
  if (isCorrect && clean.startsWith('¿')) return "Correcto.";

  // Extract reasoning by wiping out generic positive praise
  const positiveMarkers = [
      /^¡?Excelente!?\s*/i,
      /^¡?Muy bien!?\s*/i,
      /^¡?Bien!?\s*/i,
      /^¡?Perfecto!?\s*/i,
      /^¡?Correcto!?\s*/i,
      /^¡?Buen trabajo!?\s*/i,
      /^¡?Genial!?\s*/i,
      /^¡?Fantástico!?\s*/i,
      /^¡?Logrado!?\s*/i,
      /^¡?Exacto!?\s*/i
  ];
  
  // A short leading interjection ("¡Excelente perla!", "¡Ojo clínico!") says
  // nothing on its own; the marker list below only caught exact words and
  // left fragments like "Perla! El IRIS…" behind.
  let reasoning = clean.replace(/^¡[^!¡]{1,30}!\s*/, '');
  positiveMarkers.forEach(regex => {
    reasoning = reasoning.replace(regex, '');
  });
  
  // Clean leading punctuation and spaces (fixes "Nota clínica: . Es un criterio...")
  reasoning = reasoning.replace(/^[\s.,;:]+/, ''); // "Bien, aunque…" → "Aunque…"
  
  // Capitalize first letter of reasoning
  if (reasoning.length > 0) {
     reasoning = reasoning.charAt(0).toUpperCase() + reasoning.slice(1);
  }
  reasoning = reasoning.trim();
  
  if (isCorrect) {
    // "Formato: [Confirmación breve]. [Dato adicional que amplía la comprensión.]"
    return reasoning ? `Correcto. ${reasoning}` : "Correcto.";
  } else {
    // Neutral correction. Focus on the clinical fact.
    if (reasoning) {
      let prefix = "Nota clínica:";
      const flaggedLethal = card?.safety_flags?.lethal_risk || card?.safety_flags?.lethal_if_discarded;
      if (flaggedLethal && card?.expected_action === 'discard') {
        prefix = "☠️ LETAL SI SE ACEPTA:";
      } else if (flaggedLethal && card?.expected_action === 'keep') {
        prefix = "⚠️ LETAL SI SE DESCARTA:";
      } else if (card?.expected_action === 'keep') {
        prefix = "🎯 DATO CLAVE OMITIDO:"; // the player discarded data they needed
      } else if (card?.expected_action === 'discard') {
        prefix = "🧹 DESCARTE RECOMENDADO:"; // the player hoarded noise
      } else {
        const prefixes = ["Nota clínica:", "Punto clave:", "Recordatorio:"];
        prefix = prefixes[reasoning.length % prefixes.length];
      }

      return `${prefix} ${reasoning}`;
    } else {
      return "Esta decisión no sostiene. Revísala antes de cerrar el caso.";
    }
  }
};

/**
 * Shuffles the options of a boss question and updates the correct_index.
 * Returns a NEW object to avoid mutations.
 */
export function shuffleBossQuestion(q: BossQuestion): BossQuestion {
  const optionsWithMeta = q.options.map((opt, idx) => ({
    text: opt,
    isCorrect: idx === q.correct_index
  }));

  // Fisher-Yates shuffle
  for (let i = optionsWithMeta.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [optionsWithMeta[i], optionsWithMeta[j]] = [optionsWithMeta[j], optionsWithMeta[i]];
  }

  return {
    ...q,
    options: optionsWithMeta.map(o => o.text),
    correct_index: optionsWithMeta.findIndex(o => o.isCorrect)
  };
}
