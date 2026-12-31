/** What can be edited on a page in the deck, for a press and for the keyboard. */
export const FIELD = "input:not([type='checkbox']):not([type='file']), textarea, [contenteditable='true']";
/** Printed words that open where they are pressed: the ones print.css rings on hover. */
export const WORDS = [
  ".recipe-card__title--editable",
  ".recipe-card__headnote--editable",
  ".recipe-card__editable-line--editable",
  ".recipe-card__label--editable",
  ".recipe-card__label--empty",
  ".recipe-card__section-title--editable",
  ".recipe-card__label-editable",
  "[data-edit-value]",
  "[data-field-line]",
].join(", ");
