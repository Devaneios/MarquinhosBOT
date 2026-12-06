import type {
  WordlePatternEvidence,
  WordlePatternPreview,
} from '@marquinhos/contracts/wordle';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

const CELL_COLORS = {
  correct: 'bg-[#538d4e]',
  present: 'bg-[#b59f3b]',
  absent: 'bg-[#3a3a3c]',
};

/** Shows saved evidence first and lets callers inspect models without mutating that evidence. */
export function WordlePatternDisplay({
  preview,
  evidence,
  shared = false,
  unlocked = false,
}: {
  preview?: WordlePatternPreview;
  evidence?: WordlePatternEvidence | null;
  shared?: boolean;
  unlocked?: boolean;
}) {
  const { t } = useTranslation('wordle');
  const [variantIndex, setVariantIndex] = useState(0);
  const [selectedColor, setSelectedColor] =
    useState<WordlePatternPreview['colors'][number]>('correct');
  const masks = preview ? [preview.mask, ...(preview.variants ?? [])] : [];
  const mask = masks[variantIndex] ?? masks[0] ?? [];
  const color = preview?.colors.includes(selectedColor)
    ? selectedColor
    : (preview?.colors[0] ?? 'correct');
  const matched = new Set(
    evidence?.cells.map(([row, column]) => `${row},${column}`),
  );
  return (
    <div className="flex flex-col gap-3">
      {evidence && (
        <figure className="flex flex-col gap-2">
          {!shared && (
            <h4 className="text-sm font-bold text-marquinhos-text">
              {t('patternOwnTitle')}
            </h4>
          )}
          <figcaption className="text-xs text-marquinhos-text-dim">
            {t('patternEvidenceDate', { date: evidence.date })}
          </figcaption>
          <div className="max-h-64 overflow-y-auto p-1">
            <div
              role="img"
              aria-label={t(
                shared ? 'galleryEvidenceLabel' : 'patternEvidenceLabel',
                {
                  color: t(`patternColor.${evidence.color}`),
                },
              )}
              className="grid w-fit gap-1"
              style={{
                gridTemplateColumns: `repeat(${evidence.feedback[0]?.length ?? 1}, 1.5rem)`,
              }}
            >
              {evidence.feedback.flatMap((row, rowIndex) =>
                row.map((color, column) => {
                  const highlighted = matched.has(`${rowIndex},${column}`);
                  return (
                    <span
                      key={`${rowIndex},${column}`}
                      aria-hidden="true"
                      data-color={color}
                      data-matched={highlighted}
                      className={`h-6 w-6 rounded-sm ${CELL_COLORS[color]} ${highlighted ? 'ring-2 ring-white ring-inset' : 'opacity-35'}`}
                    />
                  );
                }),
              )}
            </div>
          </div>
          <p className="text-xs text-marquinhos-text-dim">
            {t('patternHighlightHint')}
          </p>
        </figure>
      )}
      {unlocked && !evidence && (
        <p className="text-xs text-marquinhos-text-dim">
          {t('patternEvidenceUnavailable')}
        </p>
      )}
      {preview && (
        <div className="flex flex-col gap-2">
          <h4 className="text-sm font-bold text-marquinhos-text">
            {t('patternModelsTitle')}
          </h4>
          <p className="text-xs text-marquinhos-text-dim">
            {t('patternSubsetHint')}
          </p>
          <div className="flex flex-wrap gap-3">
            {masks.length > 1 && (
              <label className="text-xs text-marquinhos-text-dim">
                {t('patternVersion')}
                <select
                  className="ml-2 border border-marquinhos-border bg-[#1c1b1c] p-1"
                  value={variantIndex}
                  onChange={(event) =>
                    setVariantIndex(Number(event.target.value))
                  }
                >
                  {masks.map((_, index) => (
                    <option key={index} value={index}>
                      {t('patternVersionNumber', { number: index + 1 })}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="text-xs text-marquinhos-text-dim">
              {t('patternModelColor')}
              <select
                className="ml-2 border border-marquinhos-border bg-[#1c1b1c] p-1"
                value={color}
                onChange={(event) => {
                  const next = preview.colors.find(
                    (value) => value === event.target.value,
                  );
                  if (next) setSelectedColor(next);
                }}
              >
                {preview.colors.map((value) => (
                  <option key={value} value={value}>
                    {t(`patternColor.${value}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-xs text-marquinhos-text-dim">
            {t('patternDimensions', {
              width: mask[0]?.length ?? 0,
              height: mask.length,
            })}{' '}
            ·{' '}
            {t('patternOrientations', {
              rotations: preview.rotations
                .map((value) => `${value}°`)
                .join(', '),
            })}
          </p>
          <div
            role="img"
            aria-label={t('patternPreviewLabel', {
              color: t(`patternColor.${color}`),
            })}
            className="grid w-fit gap-1"
            style={{
              gridTemplateColumns: `repeat(${mask[0]?.length ?? 1}, 1.25rem)`,
            }}
          >
            {mask.flatMap((row, rowIndex) =>
              [...row].map((cell, column) => (
                <span
                  key={`${rowIndex},${column}`}
                  data-required={cell === '#'}
                  aria-hidden="true"
                  className={`h-5 w-5 rounded-sm border ${cell === '#' ? `${CELL_COLORS[color]} border-white/30` : 'border-dashed border-white/20'}`}
                />
              )),
            )}
          </div>
          {preview.rotations.length > 1 && (
            <p className="text-xs text-marquinhos-text-dim">
              {t('patternRotationHint')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
