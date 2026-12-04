#!/usr/bin/env node
// search — POST /search，Sciverse 统一学术检索默认首选入口（智能双引擎路由 + 去重 + compact 视图）。
import { callSciverse, readJsonArg, toUnifiedSearchPayload } from "./_common.mjs";

const body = toUnifiedSearchPayload(readJsonArg());
const result = await callSciverse("POST", "/search", { body });
console.log(JSON.stringify(result));
