import type { ExcaliburGraphicsContextWebGL } from "excalibur";

import { Shader } from "excalibur";

import { worldTime } from "./world-time";



/**
 * The first shader compiled from each pair of sources, which the others like it draw with.
 */
const compiled = new Map<string, Shader>();

/**
 * The shader each program drew for last, whose values it still holds.
 */
const drawing = new WeakMap<WebGLProgram, Shader>();

/**
 * A material's shader, with values of its own but drawn by the same program as every other from the same
 * sources. The engine compiles one for each material, and each one stops the game for as long as that
 * takes, such as whenever a zombie first glows in another color.
 */
class SharedShader extends Shader {
  /**
   * Readies the shader: compiled if it's the first from its sources, and otherwise sharing the first's program.
   *
   * @returns The program
   */
  override compile(): WebGLProgram {
    const source = `${this.vertexSource}${this.fragmentSource}`;
    const first = compiled.get(source);

    if (!first) {
      compiled.set(source, this);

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

  /**
   * Sets one of the shader's numbers, with the world's own clock in place of the engine's, which runs on
   * while the game is paused.
   *
   * @param name The number's name
   * @param value The number
   * @returns Whether the shader takes it
   */
  override trySetUniformFloat(name: string, value: number): boolean {
    return super.trySetUniformFloat(name, name === "u_time_ms" ? worldTime() : value);
  }
}

/**
 * Has every material made from here on share its program with those like it.
 *
 * @param context The engine's context
 */
export function shareShaders(context: ExcaliburGraphicsContextWebGL): void {
  context.createShader = (options) => {
    const shader = new SharedShader({ ...options, graphicsContext: context });

    shader.compile();

    return shader;
  };
}
