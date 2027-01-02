import { expose } from "comlink";
import { dataUrl } from "./dataUrl";
import { LocalRouting } from "./LocalRouting";
import { createRoutingApi } from "./routingApi";

expose(createRoutingApi(new LocalRouting(dataUrl())));
