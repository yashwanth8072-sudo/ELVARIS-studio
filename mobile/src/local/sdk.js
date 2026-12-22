// The Anthropic SDK, allowed to run in the app: the key belongs to the person holding the phone and goes nowhere but Anthropic.
import Base from '@anthropic-ai/sdk';
export default class Anthropic extends Base { constructor(o = {}) { super({ ...o, dangerouslyAllowBrowser: true }); } }
