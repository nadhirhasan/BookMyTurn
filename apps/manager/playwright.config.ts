import {defineConfig} from '@playwright/test';
import path from 'node:path';
const env={CI:'1',EXPO_PUBLIC_SUPABASE_URL:'https://example.supabase.co',EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_ci_placeholder'};
// Local runs use Microsoft Edge (Chrome is unreliable on this machine); CI keeps its bundled Chromium.
export default defineConfig({testDir:'./e2e',outputDir:'../../.artifacts/barber-e2e',workers:1,fullyParallel:false,retries:process.env.CI?1:0,timeout:45000,use:{baseURL:'http://127.0.0.1:8085',viewport:{width:393,height:852},trace:'retain-on-failure',...(process.env.CI?{}:{channel:'msedge'})},webServer:[{command:'node ../../node_modules/expo/bin/cli start --web --port 8085',url:'http://127.0.0.1:8085',reuseExistingServer:false,timeout:120000,env},{command:'node ../../node_modules/expo/bin/cli start --web --port 8086',cwd:path.resolve(__dirname,'../customer'),url:'http://127.0.0.1:8086',reuseExistingServer:false,timeout:120000,env}]});
