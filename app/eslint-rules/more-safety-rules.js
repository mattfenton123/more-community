/**
 * Zero-dependency ESLint 10 safety plugin for More Community.
 * Prevents the exact classes of runtime crashes caught in production:
 *  1. `more/rules-of-hooks`: flags React hooks called after an early return or inside conditionals/loops (React #300 / #310).
 *  2. `more/use-toast-destructure`: flags `const toast = useToast()` instead of `const { toast } = useToast()`.
 */

const HOOK_NAME_RE = /^use[A-Z0-9]/;

function isHookCallee(callee) {
  if (!callee) return false;
  if (callee.type === 'Identifier' && HOOK_NAME_RE.test(callee.name)) return true;
  if (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.object?.type === 'Identifier' &&
    callee.object.name === 'React' &&
    callee.property?.type === 'Identifier' &&
    HOOK_NAME_RE.test(callee.property.name)
  ) {
    return true;
  }
  return false;
}

function getFunctionName(node) {
  if (node.id?.name) return node.id.name;
  const parent = node.parent;
  if (parent?.type === 'VariableDeclarator' && parent.id?.type === 'Identifier') {
    return parent.id.name;
  }
  if (parent?.type === 'ExportDefaultDeclaration') {
    return 'DefaultComponent';
  }
  return '';
}

function isComponentOrHookFunction(node) {
  const name = getFunctionName(node);
  if (!name) return false;
  return /^[A-Z]/.test(name) || HOOK_NAME_RE.test(name);
}

function isInsideConditionalOrLoop(callNode, fnNode) {
  let child = callNode;
  let parent = callNode.parent;
  while (parent && parent !== fnNode) {
    if (
      parent.type === 'IfStatement' &&
      (parent.consequent === child || parent.alternate === child)
    ) {
      return true;
    }
    if (
      parent.type === 'ConditionalExpression' &&
      (parent.consequent === child || parent.alternate === child)
    ) {
      return true;
    }
    if (parent.type === 'LogicalExpression' && parent.right === child) {
      return true;
    }
    if (
      parent.type === 'ForStatement' ||
      parent.type === 'ForInStatement' ||
      parent.type === 'ForOfStatement' ||
      parent.type === 'WhileStatement' ||
      parent.type === 'DoWhileStatement' ||
      parent.type === 'SwitchStatement' ||
      parent.type === 'CatchClause'
    ) {
      return true;
    }
    child = parent;
    parent = parent.parent;
  }
  return false;
}

const rulesOfHooksRule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow React hooks inside conditionals/loops or after early returns in components and custom hooks.',
    },
    schema: [],
  },
  create(context) {
    const fnStack = [];

    function enterFn(node) {
      fnStack.push({
        node,
        isComponentOrHook: isComponentOrHookFunction(node),
        sawTopLevelReturn: false,
      });
    }

    function exitFn() {
      fnStack.pop();
    }

    function currentFn() {
      return fnStack[fnStack.length - 1] || null;
    }

    return {
      FunctionDeclaration: enterFn,
      'FunctionDeclaration:exit': exitFn,
      FunctionExpression: enterFn,
      'FunctionExpression:exit': exitFn,
      ArrowFunctionExpression: enterFn,
      'ArrowFunctionExpression:exit': exitFn,

      'ReturnStatement:exit'() {
        const fn = currentFn();
        if (!fn || !fn.isComponentOrHook) return;
        fn.sawTopLevelReturn = true;
      },

      CallExpression(node) {
        if (!isHookCallee(node.callee)) return;
        const fn = currentFn();
        if (!fn) return;
        const hookName =
          node.callee.type === 'Identifier'
            ? node.callee.name
            : `React.${node.callee.property.name}`;

        if (!fn.isComponentOrHook) {
          // Ignore hooks inside callbacks only if outer isn't a component, otherwise report
          const outerComponent = fnStack.some((f) => f.isComponentOrHook);
          if (outerComponent) {
            context.report({
              node,
              message: `React Hook "${hookName}" cannot be called inside a nested callback. Move it to the top level of the component.`,
            });
          }
          return;
        }

        if (isInsideConditionalOrLoop(node, fn.node)) {
          context.report({
            node,
            message: `React Hook "${hookName}" is called conditionally. Hooks must run unconditionally in the exact same order every render.`,
          });
          return;
        }

        if (fn.sawTopLevelReturn) {
          context.report({
            node,
            message: `React Hook "${hookName}" is called after an early return statement. Move all hooks above early returns to prevent React #300/#310 crashes.`,
          });
        }
      },
    };
  },
};

const useToastDestructureRule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Require destructuring `{ toast } = useToast()` so callers do not crash calling `.error()` on the context object.',
    },
    schema: [],
  },
  create(context) {
    return {
      VariableDeclarator(node) {
        if (
          node.init?.type === 'CallExpression' &&
          node.init.callee?.type === 'Identifier' &&
          node.init.callee.name === 'useToast' &&
          node.id?.type === 'Identifier'
        ) {
          context.report({
            node,
            message: `Destructure useToast(): use "const { toast } = useToast()" instead of "const ${node.id.name} = useToast()".`,
          });
        }
      },
    };
  },
};

export default {
  rules: {
    'rules-of-hooks': rulesOfHooksRule,
    'use-toast-destructure': useToastDestructureRule,
  },
};
