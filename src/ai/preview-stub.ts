/** Replaces the local AI libraries in static previews, where model downloads are blocked anyway. */
const no = () => { throw new Error('Local AI is not part of this preview. It works on the deployed site.'); };
export const pipeline = no, CreateMLCEngine = no, hasModelInCache = async () => false, deleteModelAllInfoInCache = async () => {}, prebuiltAppConfig = { model_list: [] }, env = { backends: { onnx: { wasm: undefined } } };
export default '';
