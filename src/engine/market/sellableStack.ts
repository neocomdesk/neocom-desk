export function isSellableStack(stack: {
  is_singleton?: boolean;
  is_blueprint_copy?: boolean;
}): boolean {
  return !stack.is_singleton && !stack.is_blueprint_copy;
}
