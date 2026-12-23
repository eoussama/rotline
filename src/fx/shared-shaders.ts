import type { ExcaliburGraphicsContextWebGL } from "excalibur";

import { Shader } from "excalibur";



/**
 * The first shader compiled from each source, which the others like it draw with.
 */
const compiled = new Map<string, Shader>();

/**
 * The shader each program drew for last, whose values it still holds.
 */
const drawing = new WeakMap<WebGLProgram, Shader>();

/**
 * A material's shader, with values of its own but drawn by the same program as every other from the same
 * source. The engine compiles one for each material, and each one stops the game for as long as that
 * takes, such as whenever a zombie first glows in another color.
 */
class SharedShader extends Shader {
  /**
   * Readies the shader: compiled if it's the first from its source, and otherwise sharing the first's program.
   *
   * @returns The program
   */
  override compile(): WebGLProgram {
    const first = compiled.get(this.fragmentSource);

    if (!first) {
      compiled.set(this.fragmentSource, this);

      return super.compile();
    }

    const { program, attributes } = first;

    // The engine keeps the rest of what it learned while compiling to itself.
    Object.assign(this, { program, attributes, _uniforms: Reflect.get(first, "_uniforms"), _compiled: true });

    return program;
  }

  /**
   * Readies the program to draw with this shader's own values.
   */
  override use(): void {
    if (drawing.get(this.program) !== this) {
      drawing.set(this.program, this);
      this.flagUniformsDirty();
    }

    super.use();
  }
}

/**
 * Has every material made from here on share its program with those like it. Called again once the
 * browser has taken the graphics card away and given it back, and the programs with it.
 *
 * @param context The engine's context
 */
export function shareShaders(context: ExcaliburGraphicsContextWebGL): void {
  compiled.clear();
  context.createShader = (options) => {
    const shader = new SharedShader({ ...options, graphicsContext: context });

    shader.compile();

    return shader;
  };
}
