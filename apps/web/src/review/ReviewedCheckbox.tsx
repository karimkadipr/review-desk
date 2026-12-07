type ReviewedCheckboxProps = {
  isReviewed: boolean;
  onReviewedChange: (isReviewed: boolean) => void;
};

export function ReviewedCheckbox({ isReviewed, onReviewedChange }: ReviewedCheckboxProps) {
  return (
    <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-gray-400 select-none">
      <input
        type="checkbox"
        checked={isReviewed}
        onChange={(changeEvent) => onReviewedChange(changeEvent.target.checked)}
        className="h-4 w-4 cursor-pointer accent-green-500"
      />
      Reviewed
    </label>
  );
}
