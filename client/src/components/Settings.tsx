import { useEffect, useState } from 'react';
import type { GameSettings } from 'shared';

type Props = {
  settings: GameSettings;
  disabled: boolean;
  onSave: (patch: Partial<GameSettings>) => void;
};

const intIn = (value: string, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(Number(value) || min)));

export default function Settings({ settings, disabled, onSave }: Props) {
  const [draft, setDraft] = useState(settings);
  const [dirty, setDirty] = useState(false);

  // Gelen her state yayininda taslak sifirlanmasin; sadece kirli degilken esitle.
  useEffect(() => {
    if (!dirty) setDraft(settings);
  }, [settings]);

  const edit = (patch: Partial<GameSettings>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };

  return (
    <div className="settings-form">
      <label className="setting-row">
        <span>🏆 Kazanma puanı</span>
        <input
          type="number"
          min={1}
          max={99}
          value={draft.winVp}
          disabled={disabled}
          onChange={(e) => edit({ winVp: intIn(e.target.value, 1, 99) })}
        />
        <span className="setting-hint">Bu puana ulaşan oyunu kazanır.</span>
      </label>

      <label className="setting-row">
        <span>⚖️ Ceza eşiği</span>
        <input
          type="number"
          min={1}
          max={99}
          value={draft.discardThreshold}
          disabled={disabled}
          onChange={(e) => edit({ discardThreshold: intIn(e.target.value, 1, 99) })}
        />
        <span className="setting-hint">
          7 atıldığında elinde bu sayıdan fazla kaynak olan yarısını bankaya atar.
        </span>
      </label>

      <label className="setting-row">
        <span>🛣️ En uzun yol puanı</span>
        <input
          type="number"
          min={0}
          max={20}
          value={draft.longestRoadVp}
          disabled={disabled}
          onChange={(e) => edit({ longestRoadVp: intIn(e.target.value, 0, 20) })}
        />
        <span className="setting-hint">5+ kenarlık zincirin en uzunu bu puanı alır. 0 = bonus kapalı.</span>
      </label>

      <div className="setting-check">
        <label>
          <input
            type="checkbox"
            checked={draft.mostBuildings}
            disabled={disabled}
            onChange={(e) => edit({ mostBuildings: e.target.checked })}
          />
          🏘️ En fazla bina bonusu
        </label>
        <label>
          Puan
          <input
            type="number"
            min={1}
            max={20}
            value={draft.mostBuildingsVp}
            disabled={disabled || !draft.mostBuildings}
            onChange={(e) => edit({ mostBuildingsVp: intIn(e.target.value, 1, 20) })}
          />
        </label>
      </div>
      <p className="setting-hint">
        En çok binası olan tek oyuncuya verilir. Şehirler 1 bina sayılır; eşitlikte kimse almaz.
      </p>

      <div className="setting-check">
        <label>
          <input
            type="checkbox"
            checked={draft.knightBonus}
            disabled={disabled}
            onChange={(e) => edit({ knightBonus: e.target.checked })}
          />
          ⚔️ Şövalye bonusu <span className="muted">+2 puan</span>
        </label>
      </div>
      <p className="setting-hint">
        Haydut taşıma (şövalye) kartını 2 kez oynayan oyuncuya +2 puan ekler.
      </p>

      {disabled && <p className="muted">Ayarları değiştirmek için önce lobiye katıl.</p>}

      <button
        type="button"
        className="btn primary full"
        disabled={disabled || !dirty}
        onClick={() => {
          onSave(draft);
          setDirty(false);
        }}
      >
        Ayarları Kaydet
      </button>
    </div>
  );
}
