import initModule from './node_modules/web-gphoto2/build/libapi.mjs';

export function rethrowIfCritical(err) {
    if (err?.constructor !== Error) {
        throw err;
    }
}

const INTERFACE_CLASS = 6;
const INTERFACE_SUBCLASS = 1;
let ModulePromise;

export class Camera {
    #queue = Promise.resolve();
    #context = null;

    static async showPicker() {
        await navigator.usb.requestDevice({
            filters: [
                {
                    classCode: INTERFACE_CLASS,
                    subclassCode: INTERFACE_SUBCLASS
                }
            ]
        });
    }

    async connect() {
        if (!ModulePromise) {
            ModulePromise = initModule();
        }
        let Module = await ModulePromise;
        this.#context = await new Module.Context();
    }

    async #schedule(op) {
        let res = this.#queue.then(() => op(this.#context));
        this.#queue = res.catch(rethrowIfCritical);
        return res;
    }

    async disconnect() {
        if (this.#context && !this.#context.isDeleted()) {
            this.#context.delete();
        }
    }

    async getConfig() {
        return this.#schedule(context => context.configToJS());
    }

    async getSupportedOps() {
        if (this.#context) {
            return await this.#context.supportedOps();
        }
        throw new Error('You need to connect to the camera first');
    }

    async setConfigValue(name, value) {
        let uiTimeout;
        await this.#schedule(context => {
            uiTimeout = new Promise(resolve => setTimeout(resolve, 800));
            return context.setConfigValue(name, value);
        });
        await uiTimeout;
    }

    async capturePreviewAsBlob() {
        return this.#schedule(context => context.capturePreviewAsBlob());
    }

    async captureImageAsFile() {
        return this.#schedule(context => context.captureImageAsFile());
    }

    async consumeEvents() {
        return this.#schedule(context => context.consumeEvents());
    }
}