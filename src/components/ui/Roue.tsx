// Petite roue qui tourne, à la couleur du texte qui l'entoure.
export function Roue({ className = "h-5 w-5" }: { className?: string }) {
  return <span aria-hidden className={`inline-block shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} />;
}
