import { describe, it, expect } from 'vitest';
import { cleanMentorComment, shuffleBossQuestion } from '../utils/formatters';
import { parseVitalsFromText } from '../utils/vitalsParser';
import type { BossQuestion, Card } from '../types/game';

describe('formatters unit tests', () => {
  describe('cleanMentorComment', () => {
    const mockCard: Pick<Card, 'expected_action' | 'safety_flags'> = {
      expected_action: "keep",
      safety_flags: {}
    };

    it('should format correct response comments cleanly', () => {
      const comment = '¡Excelente! El paciente muestra mejoría con la dosis estándar.';
      const result = cleanMentorComment(comment, true, mockCard);
      expect(result).toBe('Correcto. El paciente muestra mejoría con la dosis estándar.');
    });

    it('should warn lethal-if-accepted only when the right move is to discard', () => {
      const comment = 'Está contraindicado en shock.';
      const criticalCard = { ...mockCard, expected_action: 'discard' as const, safety_flags: { lethal_risk: true } };
      const result = cleanMentorComment(comment, false, criticalCard);
      expect(result).toBe('☠️ LETAL SI SE ACEPTA: Está contraindicado en shock.');
    });

    it('should warn lethal-if-discarded when a flagged card should have been kept', () => {
      const comment = 'Se debe intubar de inmediato.';
      const criticalCard = { ...mockCard, expected_action: 'keep' as const, safety_flags: { lethal_risk: true } };
      const result = cleanMentorComment(comment, false, criticalCard);
      expect(result).toBe('⚠️ LETAL SI SE DESCARTA: Se debe intubar de inmediato.');
    });

    it('should format wrong response comment for key data omission', () => {
      const comment = 'Es un signo de alarma importante.';
      const result = cleanMentorComment(comment, false, mockCard);
      expect(result).toBe('🎯 DATO CLAVE OMITIDO: Es un signo de alarma importante.');
    });
  });

  describe('cleanMentorComment signatures', () => {
    const keepCard: Pick<Card, 'expected_action' | 'safety_flags'> = { expected_action: 'keep', safety_flags: {} };

    it('strips a mentor signature but keeps a colon that is part of the reasoning', () => {
      expect(cleanMentorComment('Castillo: Descomprime ya.', false, keepCard)).toBe('🎯 DATO CLAVE OMITIDO: Descomprime ya.');
      expect(cleanMentorComment('Dr. Vázquez: Revisa la glucosa.', false, keepCard)).toBe('🎯 DATO CLAVE OMITIDO: Revisa la glucosa.');
      const unsigned = 'Hipotensión y taquicardia completan el diagnóstico: descomprime sin esperar la placa.';
      expect(cleanMentorComment(unsigned, false, keepCard)).toBe(`🎯 DATO CLAVE OMITIDO: ${unsigned}`);
    });
  });

  describe('cleanMentorComment quips and interjections', () => {
    const keepCard: Pick<Card, 'expected_action' | 'safety_flags'> = { expected_action: 'keep', safety_flags: {} };

    it('does not scold a correct swipe with an error-only quip', () => {
      const quip = 'Mendoza: ¿Omites el dato clave? Espero que tengas un buen abogado de negligencia.';
      expect(cleanMentorComment(quip, true, keepCard)).toBe('Correcto.');
      expect(cleanMentorComment(quip, false, keepCard)).toBe('🎯 DATO CLAVE OMITIDO: ¿Omites el dato clave? Espero que tengas un buen abogado de negligencia.');
    });

    it('drops a whole leading interjection instead of leaving a fragment', () => {
      const comment = 'Navarro: ¡Excelente perla! El Síndrome Inflamatorio de Reconstitución Inmune (IRIS) puede ser fatal.';
      expect(cleanMentorComment(comment, true, keepCard)).toBe('Correcto. El Síndrome Inflamatorio de Reconstitución Inmune (IRIS) puede ser fatal.');
    });
  });

  describe('shuffleBossQuestion', () => {
    it('should shuffle options and update correct_index correctly', () => {
      const question: BossQuestion = {
        question: "Select A",
        options: ["Option A", "Option B", "Option C"],
        correct_index: 0
      };
      
      const shuffled = shuffleBossQuestion(question);
      
      expect(shuffled.options).toHaveLength(3);
      // Correct option should match the index of "Option A" in shuffled options
      const expectedCorrectOption = shuffled.options[shuffled.correct_index];
      expect(expectedCorrectOption).toBe("Option A");
    });
  });
});

describe('vitalsParser unit tests', () => {
  describe('parseVitalsFromText', () => {
    it('should parse simple vitals and label status', () => {
      const text = "El paciente reporta TA 120/80, FC 80, y T 36.5";
      const result = parseVitalsFromText(text);
      expect(result).not.toBeNull();
      expect(result?.ta).toBe("120/80");
      expect(result?.fc).toBe(80);
      expect(result?.temp).toBe(36.5);
      expect(result?.status).toBe("normal");
    });

    it('should return critical status for extreme heart rate', () => {
      const text = "Paciente inconsciente con FC 130 y TA 90/50";
      const result = parseVitalsFromText(text);
      expect(result?.status).toBe("critical");
    });

    it('should return alert status for mild fever', () => {
      const text = "Temperatura de T 37.8";
      const result = parseVitalsFromText(text);
      expect(result?.status).toBe("alert");
    });

    it('should parse blood pressure written as PA in extreme cases', () => {
      const text = "Signos Iniciales: PA 70/40 mmHg, FC 120 lpm, Temp 36°C, SatO2 88%.";
      const result = parseVitalsFromText(text);
      expect(result).not.toBeNull();
      expect(result?.ta).toBe("70/40");
      expect(result?.fc).toBe(120);
      expect(result?.temp).toBe(36);
      expect(result?.status).toBe("critical");
    });
  });
});
