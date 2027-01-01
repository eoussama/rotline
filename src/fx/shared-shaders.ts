import type { ExcaliburGraphicsContextWebGL } from "excalibur";

import { Shader } from "excalibur";

import { worldTime } from "./world-time";



/**
 * What the engine sets one of a shader's values with: its kind, its name and the value.
 */
type TSet = Parameters<Shader["trySetUniform"]>;

/**
 * The first shader compiled from each pair of sources, which the others like it draw with.
 */
const compiled = new Map<string, Shader>();

/**
 * The shader each program drew for last, whose values it still holds.
 */
const drawing = new WeakMap<WebGLProgram, Shader>();

/**
 * The values each program was offered but doesn't take. The engine offers every one it knows of each time it draws,
 * and would ask the graphics card after these anew every time.
 */
const unused = new WeakMap<WebGLProgram, Set<string>>();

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
   * Sets one of the shader's values, whatever its kind.
   *
   * @param kind Its kind
   * @param name Its name
   * @param value The value
   * @returns Whether the shader takes it
   */
  override trySetUniform(kind: TSet[0], name: string, ...value: readonly unknown[]): boolean {
    if (unused.get(this.program)?.has(name)) {
      return false;
    }

    const taken = super.trySetUniform(...[kind, name, ...value] as TSet);

    if (!taken && this.compiled && this.isCurrentlyBound) {
      unused.set(this.program, (unused.get(this.program) ?? new Set()).add(name));
    }

    return taken;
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
