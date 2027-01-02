import { registerHooks } from "node:module"

// The Worker's files import each other the way the bundler likes it, without an extension; Node wants one.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context)
    } catch (e) {
      if (specifier.startsWith(".")) return next(`${specifier}.ts`, context)
      if (specifier.startsWith("next/")) return next(`${specifier}.js`, context)
      throw e
    }
  },
})
