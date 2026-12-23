"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.archiveDocument = archiveDocument;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
async function archiveDocument(filePath, name, version) {
    const checkVersion = async () => {
        const stats = await fs.promises.stat(filePath);
        if (`${filePath}:${stats.size}:${stats.mtimeMs}` !== version) {
            throw new Error('The original document changed; it was not archived.');
        }
    };
    await checkVersion();
    const folder = path.join(path.dirname(filePath), 'Processed');
    await fs.promises.mkdir(folder, { recursive: true });
    const parsed = path.parse(name);
    for (let index = 0;; index += 1) {
        const candidate = path.join(folder, `${parsed.name}${index ? ` (${index})` : ''}${parsed.ext}`);
        try {
            await fs.promises.copyFile(filePath, candidate, fs.constants.COPYFILE_EXCL);
        }
        catch (error) {
            if (error.code === 'EEXIST')
                continue;
            throw error;
        }
        try {
            await checkVersion();
        }
        catch (error) {
            await fs.promises.unlink(candidate);
            throw error;
        }
        return candidate;
    }
}
