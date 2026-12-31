export default {
  "date": "2026-12-14",
  "sharedHosts": ["www.gstatic.com", "cdn.jsdelivr.net", "unpkg.com"],
  "siteSetNames": [
    {"value": "intercomSettings", "vendor": "Intercom", "source": "https://developers.intercom.com/installing-intercom/web/installation"},
    {"value": "zESettings", "vendor": "Zendesk", "source": "https://developer.zendesk.com/api-reference/widget/settings/"},
    {"value": "zEMessenger", "vendor": "Zendesk", "source": "https://developer.zendesk.com/api-reference/widget-messaging/web/core/"},
    {"value": "adaSettings", "vendor": "Ada", "source": "https://developers.ada.cx/reference/embed2-quick-start"},
    {"value": "__lc", "vendor": "LiveChat (Text)", "source": "https://platform.text.com/docs/extending-chat-widget/javascript-api"},
    {"value": "hsConversationsSettings", "vendor": "HubSpot", "source": "https://developers.hubspot.com/docs/api/conversation/chat-widget-sdk"},
    {"value": "hsConversationsOnReady", "vendor": "HubSpot", "source": "https://developers.hubspot.com/docs/api/conversation/chat-widget-sdk"},
    {"value": "gladlyConfig", "vendor": "Gladly", "source": "https://developer.gladly.com/chat/"},
    {"value": "difyChatbotConfig", "vendor": "Dify", "source": "https://docs.dify.ai/en/use-dify/publish/webapp/embedding-in-websites.md"},
    {"value": "_smartsupp", "vendor": "Smartsupp", "source": "https://docs.smartsupp.com/chat-box/installation/"},
    {"value": "chatwootSettings", "vendor": "Chatwoot", "source": "https://www.chatwoot.com/hc/user-guide/articles/1677587234-how-to-send-additional-user-information-to-chatwoot-using-sdk"},
    {"value": "ymConfig", "vendor": "Yellow.ai", "source": "https://docs.yellow.ai/docs/platform_concepts/channelConfiguration/web-widget"},
    {"value": "haptikInitSettings", "vendor": "Haptik", "source": "https://docs.haptik.ai/web-sdk/how-to-deploy-a-bot-on-my-website"},
    {"value": "watsonAssistantChatOptions", "vendor": "IBM", "source": "https://cloud.ibm.com/docs/watson-assistant?topic=watson-assistant-web-chat-architecture&format=markdown"},
    {"value": "Tawk_API", "vendor": "tawk.to", "source": "https://developer.tawk.to/jsapi/"}
  ],
  "vendors": [
    {"id": "vendor:intercom", "vendor": "Intercom", "agent": "Fin", "proves": "widget", "aiSource": "https://www.intercom.com/help/en/articles/7120684-fin-ai-agent-explained", "rules": [
      {"id": "intercom/req/widget.intercom.io", "kind": "request", "match": "host", "host": "widget.intercom.io", "source": "https://developers.intercom.com/installing-intercom/web/installation"},
      {"id": "intercom/req/api-iam.intercom.io", "kind": "request", "match": "host", "host": "api-iam.intercom.io", "source": "https://developers.intercom.com/installing-intercom/web/installation"},
      {"id": "intercom/req/api-iam.eu.intercom.io", "kind": "request", "match": "host", "host": "api-iam.eu.intercom.io", "source": "https://developers.intercom.com/installing-intercom/web/installation"},
      {"id": "intercom/req/api-iam.au.intercom.io", "kind": "request", "match": "host", "host": "api-iam.au.intercom.io", "source": "https://developers.intercom.com/installing-intercom/web/installation"},
      {"id": "intercom/mark/window.Intercom", "kind": "marker", "match": "global", "value": "Intercom", "source": "https://developers.intercom.com/installing-intercom/web/installation"},
      {"id": "intercom/mark/script[src*=\"widget.intercom.io/widget/\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"widget.intercom.io/widget/\"]", "source": "https://developers.intercom.com/installing-intercom/web/installation"}
    ]},
    {"id": "vendor:zendesk", "vendor": "Zendesk", "agent": "Zendesk AI agents (Web Widget / messaging)", "proves": "widget", "aiSource": "https://developer.zendesk.com/api-reference/widget-messaging/web/core/", "rules": [
      {"id": "zendesk/req/static.zdassets.com", "kind": "request", "match": "host", "host": "static.zdassets.com", "source": "https://developer.zendesk.com/documentation/zendesk-web-widget-sdks/sdks/web/csp/"},
      {"id": "zendesk/req/api.smooch.io", "kind": "request", "match": "host", "host": "api.smooch.io", "source": "https://developer.zendesk.com/documentation/zendesk-web-widget-sdks/sdks/web/csp/"},
      {"id": "zendesk/req/media.smooch.io", "kind": "request", "match": "host", "host": "media.smooch.io", "source": "https://developer.zendesk.com/documentation/zendesk-web-widget-sdks/sdks/web/csp/"},
      {"id": "zendesk/mark/script#ze-snippet", "kind": "marker", "match": "selector", "value": "script#ze-snippet", "source": "https://developer.zendesk.com/documentation/zendesk-web-widget-sdks/sdks/web/csp/"},
      {"id": "zendesk/mark/script[src*=\"static.zdassets.com/ekr/snippet.js\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"static.zdassets.com/ekr/snippet.js\"]", "source": "https://developer.zendesk.com/documentation/zendesk-web-widget-sdks/sdks/web/csp/"},
      {"id": "zendesk/mark/window.zE", "kind": "marker", "match": "global", "value": "zE", "source": "https://developer.zendesk.com/api-reference/widget-messaging/web/core/"}
    ]},
    {"id": "vendor:ada", "vendor": "Ada", "agent": "Ada AI Agent", "proves": "widget", "aiSource": "https://developers.ada.cx/reference/embed2-quick-start", "rules": [
      {"id": "ada/req/static.ada.support", "kind": "request", "match": "host", "host": "static.ada.support", "source": "https://developers.ada.cx/reference/embed2-quick-start"},
      {"id": "ada/mark/script#__ada", "kind": "marker", "match": "selector", "value": "script#__ada", "source": "https://developers.ada.cx/reference/embed2-quick-start"},
      {"id": "ada/mark/script[src*=\"static.ada.support/embed2.js\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"static.ada.support/embed2.js\"]", "source": "https://developers.ada.cx/reference/embed2-quick-start"},
      {"id": "ada/mark/window.adaEmbed", "kind": "marker", "match": "global", "value": "adaEmbed", "source": "https://developers.ada.cx/reference/embed2-quick-start"}
    ]},
    {"id": "vendor:tidio", "vendor": "Tidio", "agent": "Lyro", "proves": "widget", "aiSource": "https://www.tidio.com/", "rules": [
      {"id": "tidio/req/code.tidio.co", "kind": "request", "match": "host", "host": "code.tidio.co", "source": "https://developers.tidio.com/docs/widget-code-snipets"},
      {"id": "tidio/mark/script[src*=\"code.tidio.co\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"code.tidio.co\"]", "source": "https://developers.tidio.com/docs/widget-code-snipets"},
      {"id": "tidio/mark/window.tidioChatApi", "kind": "marker", "match": "global", "value": "tidioChatApi", "source": "https://developers.tidio.com/docs/widget-code-snipets"},
      {"id": "tidio/mark/document event tidioChat-ready", "kind": "marker", "match": "event", "value": "tidioChat-ready", "evaluated": false, "source": "https://developers.tidio.com/docs/widget-code-snipets"}
    ]},
    {"id": "vendor:crisp", "vendor": "Crisp", "agent": "Crisp AI Agent", "proves": "widget", "aiSource": "https://crisp.chat/en/", "rules": [
      {"id": "crisp/req/client.crisp.chat", "kind": "request", "match": "host", "host": "client.crisp.chat", "source": "https://docs.crisp.chat/guides/others/whitelisting-our-systems/crisp-domain-names/"},
      {"id": "crisp/req/client.relay.crisp.chat", "kind": "request", "match": "host", "host": "client.relay.crisp.chat", "source": "https://docs.crisp.chat/guides/others/whitelisting-our-systems/crisp-domain-names/"},
      {"id": "crisp/req/image.crisp.chat", "kind": "request", "match": "host", "host": "image.crisp.chat", "source": "https://docs.crisp.chat/guides/others/whitelisting-our-systems/crisp-domain-names/"},
      {"id": "crisp/req/storage.crisp.chat", "kind": "request", "match": "host", "host": "storage.crisp.chat", "source": "https://docs.crisp.chat/guides/others/whitelisting-our-systems/crisp-domain-names/"},
      {"id": "crisp/mark/window.$crisp", "kind": "marker", "match": "global", "value": "$crisp", "source": "https://docs.crisp.chat/guides/chatbox-sdks/web-sdk/dollar-crisp/"},
      {"id": "crisp/mark/script[src*=\"client.crisp.chat/l.js\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"client.crisp.chat/l.js\"]", "source": "https://docs.crisp.chat/guides/others/whitelisting-our-systems/crisp-domain-names/"}
    ]},
    {"id": "vendor:livechat", "vendor": "LiveChat (Text)", "agent": "Text AI Agent", "proves": "widget", "aiSource": "https://www.livechat.com/", "rules": [
      {"id": "livechat/req/cdn.livechatinc.com", "kind": "request", "match": "host", "host": "cdn.livechatinc.com", "source": "https://platform.text.com/docs/extending-chat-widget/javascript-api"},
      {"id": "livechat/mark/window.LiveChatWidget", "kind": "marker", "match": "global", "value": "LiveChatWidget", "source": "https://platform.text.com/docs/extending-chat-widget/javascript-api"},
      {"id": "livechat/mark/script[src*=\"cdn.livechatinc.com/tracking.js\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"cdn.livechatinc.com/tracking.js\"]", "source": "https://platform.text.com/docs/extending-chat-widget/javascript-api"}
    ]},
    {"id": "vendor:freshworks", "vendor": "Freshworks (Freshchat)", "agent": "Freshchat AI-powered chatbots", "proves": "widget", "aiSource": "https://www.freshworks.com/live-chat-software/", "rules": [
      {"id": "freshworks/req/wchat.freshchat.com", "kind": "request", "match": "host", "host": "wchat.freshchat.com", "source": "https://developers.freshchat.com/web-sdk/"},
      {"id": "freshworks/mark/window.fcWidget", "kind": "marker", "match": "global", "value": "fcWidget", "source": "https://developers.freshchat.com/web-sdk/"},
      {"id": "freshworks/mark/script[src*=\"wchat.freshchat.com/js/widget.js\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"wchat.freshchat.com/js/widget.js\"]", "source": "https://developers.freshchat.com/web-sdk/"}
    ]},
    {"id": "vendor:hubspot", "vendor": "HubSpot", "agent": "HubSpot chatbots (chatflows)", "proves": "widget", "aiSource": "https://www.hubspot.com/products/crm/chatbot-builder", "rules": [
      {"id": "hubspot/mark/window.HubSpotConversations", "kind": "marker", "match": "global", "value": "HubSpotConversations", "source": "https://developers.hubspot.com/docs/api/conversation/chat-widget-sdk"}
    ]},
    {"id": "vendor:gorgias", "vendor": "Gorgias", "agent": "Gorgias AI Agent", "proves": "widget", "aiSource": "https://docs.gorgias.com/en-US/advanced-customization-new-chat-81792", "rules": [
      {"id": "gorgias/mark/window.GorgiasChat", "kind": "marker", "match": "global", "value": "GorgiasChat", "source": "https://docs.gorgias.com/en-US/advanced-customization-new-chat-81792"},
      {"id": "gorgias/mark/#gorgias-chat-container", "kind": "marker", "match": "selector", "value": "#gorgias-chat-container", "source": "https://docs.gorgias.com/en-US/advanced-customization-new-chat-81792"},
      {"id": "gorgias/mark/#gorgias-chat-container iframe#chat-button", "kind": "marker", "match": "selector", "value": "#gorgias-chat-container iframe#chat-button", "source": "https://docs.gorgias.com/en-US/advanced-customization-new-chat-81792"},
      {"id": "gorgias/mark/#gorgias-chat-container iframe#chat-window", "kind": "marker", "match": "selector", "value": "#gorgias-chat-container iframe#chat-window", "source": "https://docs.gorgias.com/en-US/advanced-customization-new-chat-81792"},
      {"id": "gorgias/mark/window event gorgias-widget-loaded", "kind": "marker", "match": "event", "value": "gorgias-widget-loaded", "evaluated": false, "source": "https://docs.gorgias.com/en-US/advanced-customization-new-chat-81792"}
    ]},
    {"id": "vendor:gladly", "vendor": "Gladly", "agent": "Gladly AI", "proves": "widget", "aiSource": "https://developer.gladly.com/chat/", "rules": [
      {"id": "gladly/req/cdn.gladly.com", "kind": "request", "match": "host", "host": "cdn.gladly.com", "source": "https://developer.gladly.com/chat/"},
      {"id": "gladly/req/chat-assets.cdn.gladly.com", "kind": "request", "match": "host", "host": "chat-assets.cdn.gladly.com", "source": "https://developer.gladly.com/chat/"},
      {"id": "gladly/req/chat-sdk.cdn.gladly.com", "kind": "request", "match": "host", "host": "chat-sdk.cdn.gladly.com", "source": "https://developer.gladly.com/chat/"},
      {"id": "gladly/req/api.us-1.gladly.chat", "kind": "request", "match": "host", "host": "api.us-1.gladly.chat", "source": "https://developer.gladly.com/chat/"},
      {"id": "gladly/req/ws.us-1.gladly.chat", "kind": "request", "match": "host", "host": "ws.us-1.gladly.chat", "source": "https://developer.gladly.com/chat/"},
      {"id": "gladly/mark/window.Gladly", "kind": "marker", "match": "global", "value": "Gladly", "source": "https://developer.gladly.com/chat/"},
      {"id": "gladly/mark/script[src*=\"cdn.gladly.com/chat-sdk/widget.js\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"cdn.gladly.com/chat-sdk/widget.js\"]", "source": "https://developer.gladly.com/chat/"}
    ]},
    {"id": "vendor:glia", "vendor": "Glia", "agent": "Glia AI (source describes voice AI for banking)", "proves": "widget", "aiSource": "https://glia.com/", "rules": [
      {"id": "glia/req/api.glia.com", "kind": "request", "match": "host", "host": "api.glia.com", "source": "https://sdk-docs.glia.com/visitor-js-api/current/"},
      {"id": "glia/mark/script[src*=\"api.glia.com/salemove_integration.js\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"api.glia.com/salemove_integration.js\"]", "source": "https://sdk-docs.glia.com/visitor-js-api/current/"}
    ]},
    {"id": "vendor:amazon-connect", "vendor": "Amazon Connect", "agent": "Amazon Lex bot in Connect chat widget", "proves": "widget", "aiSource": "https://docs.aws.amazon.com/connect/latest/adminguide/supported-snippet-fields.html", "rules": [
      {"id": "amazon-connect/mark/window.amazon_connect", "kind": "marker", "match": "global", "value": "amazon_connect", "source": "https://docs.aws.amazon.com/connect/latest/adminguide/target-widget-button.html"},
      {"id": "amazon-connect/mark/#amazon-connect-open-widget-button", "kind": "marker", "match": "selector", "value": "#amazon-connect-open-widget-button", "source": "https://docs.aws.amazon.com/connect/latest/adminguide/target-widget-button.html"},
      {"id": "amazon-connect/mark/#amazon-connect-close-widget-button", "kind": "marker", "match": "selector", "value": "#amazon-connect-close-widget-button", "source": "https://docs.aws.amazon.com/connect/latest/adminguide/target-widget-button.html"},
      {"id": "amazon-connect/mark/#amazon-connect-widget-frame", "kind": "marker", "match": "selector", "value": "#amazon-connect-widget-frame", "source": "https://docs.aws.amazon.com/connect/latest/adminguide/target-widget-button.html"}
    ]},
    {"id": "vendor:google-dialogflow", "vendor": "Google (Dialogflow CX Messenger)", "agent": "Dialogflow CX agent", "proves": "agent", "aiSource": "https://docs.cloud.google.com/dialogflow/cx/docs/concept/integration/dialogflow-messenger", "rules": [
      {"id": "google-dialogflow/req/www.gstatic.com/dialogflow-console/fast/df-messenger/", "kind": "request", "match": "host-path", "host": "www.gstatic.com", "path": "/dialogflow-console/fast/df-messenger/", "source": "https://docs.cloud.google.com/dialogflow/cx/docs/concept/integration/dialogflow-messenger"},
      {"id": "google-dialogflow/mark/df-messenger", "kind": "marker", "match": "selector", "value": "df-messenger", "source": "https://docs.cloud.google.com/dialogflow/cx/docs/concept/integration/dialogflow-messenger"},
      {"id": "google-dialogflow/mark/df-messenger-chat", "kind": "marker", "match": "selector", "value": "df-messenger-chat", "source": "https://docs.cloud.google.com/dialogflow/cx/docs/concept/integration/dialogflow-messenger"},
      {"id": "google-dialogflow/mark/script[src*=\"dialogflow-console/fast/df-messenger\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"dialogflow-console/fast/df-messenger\"]", "source": "https://docs.cloud.google.com/dialogflow/cx/docs/concept/integration/dialogflow-messenger"}
    ]},
    {"id": "vendor:microsoft", "vendor": "Microsoft (Copilot Studio / Bot Framework Web Chat)", "agent": "Copilot Studio agent", "proves": "widget", "aiSource": "https://learn.microsoft.com/en-us/microsoft-copilot-studio/customize-default-canvas", "rules": [
      {"id": "microsoft/req/cdn.botframework.com", "kind": "request", "match": "host", "host": "cdn.botframework.com", "source": "https://raw.githubusercontent.com/microsoft/BotFramework-WebChat/main/README.md"},
      {"id": "microsoft/mark/script[src*=\"cdn.botframework.com/botframework-webchat\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"cdn.botframework.com/botframework-webchat\"]", "source": "https://raw.githubusercontent.com/microsoft/BotFramework-WebChat/main/README.md"},
      {"id": "microsoft/mark/window.WebChat", "kind": "marker", "match": "global", "value": "WebChat", "source": "https://raw.githubusercontent.com/microsoft/BotFramework-WebChat/main/README.md"}
    ]},
    {"id": "vendor:kommunicate", "vendor": "Kommunicate", "agent": "Kommunicate AI agent", "proves": "widget", "aiSource": "https://docs.kommunicate.io/docs/web-installation", "rules": [
      {"id": "kommunicate/req/widget.kommunicate.io", "kind": "request", "match": "host", "host": "widget.kommunicate.io", "source": "https://docs.kommunicate.io/docs/web-installation"},
      {"id": "kommunicate/mark/window.kommunicate", "kind": "marker", "match": "global", "value": "kommunicate", "source": "https://docs.kommunicate.io/docs/web-installation"},
      {"id": "kommunicate/mark/window.Kommunicate", "kind": "marker", "match": "global", "value": "Kommunicate", "source": "https://docs.kommunicate.io/docs/web-installation"},
      {"id": "kommunicate/mark/script[src*=\"widget.kommunicate.io\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"widget.kommunicate.io\"]", "source": "https://docs.kommunicate.io/docs/web-installation"}
    ]},
    {"id": "vendor:botpress", "vendor": "Botpress", "agent": "Botpress AI agent (Webchat)", "proves": "agent", "aiSource": "https://botpress.com/", "rules": [
      {"id": "botpress/req/cdn.botpress.cloud", "kind": "request", "match": "host", "host": "cdn.botpress.cloud", "source": "https://botpress.com/docs/webchat/get-started/embedding-webchat"},
      {"id": "botpress/mark/window.botpress", "kind": "marker", "match": "global", "value": "botpress", "source": "https://botpress.com/docs/webchat/get-started/embedding-webchat"},
      {"id": "botpress/mark/script[src*=\"cdn.botpress.cloud/webchat/\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"cdn.botpress.cloud/webchat/\"]", "source": "https://botpress.com/docs/webchat/get-started/embedding-webchat"},
      {"id": "botpress/mark/.bpFab", "kind": "marker", "match": "selector", "value": ".bpFab", "source": "https://botpress.com/docs/webchat/get-started/embedding-webchat"},
      {"id": "botpress/mark/.bpWebchat", "kind": "marker", "match": "selector", "value": ".bpWebchat", "source": "https://botpress.com/docs/webchat/get-started/embedding-webchat"}
    ]},
    {"id": "vendor:voiceflow", "vendor": "Voiceflow", "agent": "Voiceflow AI agent (web chat)", "proves": "agent", "aiSource": "https://www.voiceflow.com/", "rules": [
      {"id": "voiceflow/req/cdn.voiceflow.com", "kind": "request", "match": "host", "host": "cdn.voiceflow.com", "source": "https://raw.githubusercontent.com/voiceflow/react-chat/master/README.md"},
      {"id": "voiceflow/req/general-runtime.voiceflow.com", "kind": "request", "match": "host", "host": "general-runtime.voiceflow.com", "source": "https://raw.githubusercontent.com/voiceflow/react-chat/master/README.md"},
      {"id": "voiceflow/mark/window.voiceflow", "kind": "marker", "match": "global", "value": "voiceflow", "source": "https://raw.githubusercontent.com/voiceflow/react-chat/master/README.md"},
      {"id": "voiceflow/mark/script[src*=\"cdn.voiceflow.com/widget\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"cdn.voiceflow.com/widget\"]", "source": "https://raw.githubusercontent.com/voiceflow/react-chat/master/README.md"}
    ]},
    {"id": "vendor:chatbase", "vendor": "Chatbase", "agent": "Chatbase AI agent", "proves": "agent", "aiSource": "https://www.chatbase.co/docs/developer-guides/javascript-embed", "rules": [
      {"id": "chatbase/mark/window.chatbase", "kind": "marker", "match": "global", "value": "chatbase", "source": "https://www.chatbase.co/docs/developer-guides/javascript-embed"}
    ]},
    {"id": "vendor:dify", "vendor": "Dify", "agent": "Dify chatbot app", "proves": "widget", "aiSource": "https://docs.dify.ai/en/use-dify/publish/webapp/embedding-in-websites.md", "rules": [
      {"id": "dify/req/udify.app", "kind": "request", "match": "host", "host": "udify.app", "source": "https://docs.dify.ai/en/use-dify/publish/webapp/embedding-in-websites.md"},
      {"id": "dify/mark/#dify-chatbot-bubble-button", "kind": "marker", "match": "selector", "value": "#dify-chatbot-bubble-button", "source": "https://docs.dify.ai/en/use-dify/publish/webapp/embedding-in-websites.md"},
      {"id": "dify/mark/iframe[src*=\"udify.app/chatbot/\"]", "kind": "marker", "match": "selector", "value": "iframe[src*=\"udify.app/chatbot/\"]", "source": "https://docs.dify.ai/en/use-dify/publish/webapp/embedding-in-websites.md"}
    ]},
    {"id": "vendor:docsbot", "vendor": "DocsBot", "agent": "DocsBot AI", "proves": "agent", "aiSource": "https://docsbot.ai/documentation/developer/embeddable-chat-widget", "rules": [
      {"id": "docsbot/req/widget.docsbot.ai", "kind": "request", "match": "host", "host": "widget.docsbot.ai", "source": "https://docsbot.ai/documentation/developer/embeddable-chat-widget"},
      {"id": "docsbot/mark/window.DocsBotAI", "kind": "marker", "match": "global", "value": "DocsBotAI", "source": "https://docsbot.ai/documentation/developer/embeddable-chat-widget"},
      {"id": "docsbot/mark/#docsbotai-root", "kind": "marker", "match": "selector", "value": "#docsbotai-root", "source": "https://docsbot.ai/documentation/developer/embeddable-chat-widget"},
      {"id": "docsbot/mark/script[src*=\"widget.docsbot.ai/chat.js\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"widget.docsbot.ai/chat.js\"]", "source": "https://docsbot.ai/documentation/developer/embeddable-chat-widget"}
    ]},
    {"id": "vendor:kapa-ai", "vendor": "Kapa.ai", "agent": "Kapa \"Ask AI\" widget", "proves": "agent", "aiSource": "https://docs.kapa.ai/integrations/website-widget/configuration/legacy", "rules": [
      {"id": "kapa-ai/req/widget.kapa.ai", "kind": "request", "match": "host", "host": "widget.kapa.ai", "source": "https://docs.kapa.ai/integrations/website-widget/configuration/legacy"},
      {"id": "kapa-ai/mark/script[src*=\"widget.kapa.ai/kapa-widget.bundle.js\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"widget.kapa.ai/kapa-widget.bundle.js\"]", "source": "https://docs.kapa.ai/integrations/website-widget/configuration/legacy"},
      {"id": "kapa-ai/mark/script[data-website-id][src*=\"widget.kapa.ai\"]", "kind": "marker", "match": "selector", "value": "script[data-website-id][src*=\"widget.kapa.ai\"]", "source": "https://docs.kapa.ai/integrations/website-widget/configuration/legacy"},
      {"id": "kapa-ai/mark/window.Kapa", "kind": "marker", "match": "global", "value": "Kapa", "source": "https://docs.kapa.ai/integrations/website-widget/configuration/legacy"}
    ]},
    {"id": "vendor:inkeep", "vendor": "Inkeep", "agent": "Inkeep AI copilot (chat button)", "proves": "agent", "aiSource": "https://docs.inkeep.com/ui-components/js-snippet/chat-button", "rules": [
      {"id": "inkeep/mark/script[src*=\"@inkeep/cxkit-js\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"@inkeep/cxkit-js\"]", "source": "https://docs.inkeep.com/ui-components/js-snippet/chat-button"},
      {"id": "inkeep/mark/window.Inkeep", "kind": "marker", "match": "global", "value": "Inkeep", "source": "https://docs.inkeep.com/ui-components/js-snippet/chat-button"}
    ]},
    {"id": "vendor:smartsupp", "vendor": "Smartsupp", "agent": "Mira", "proves": "widget", "aiSource": "https://www.smartsupp.com/", "rules": [
      {"id": "smartsupp/req/www.smartsuppchat.com", "kind": "request", "match": "host", "host": "www.smartsuppchat.com", "source": "https://docs.smartsupp.com/chat-box/installation/"},
      {"id": "smartsupp/mark/window.smartsupp", "kind": "marker", "match": "global", "value": "smartsupp", "source": "https://docs.smartsupp.com/chat-box/installation/"},
      {"id": "smartsupp/mark/script[src*=\"smartsuppchat.com/loader.js\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"smartsuppchat.com/loader.js\"]", "source": "https://docs.smartsupp.com/chat-box/installation/"}
    ]},
    {"id": "vendor:chatwoot", "vendor": "Chatwoot", "agent": "Captain", "proves": "widget", "aiSource": "https://www.chatwoot.com/captain/", "rules": [
      {"id": "chatwoot/mark/window.$chatwoot", "kind": "marker", "match": "global", "value": "$chatwoot", "source": "https://www.chatwoot.com/hc/user-guide/articles/1677587234-how-to-send-additional-user-information-to-chatwoot-using-sdk"},
      {"id": "chatwoot/mark/window event chatwoot:ready", "kind": "marker", "match": "event", "value": "chatwoot:ready", "evaluated": false, "source": "https://www.chatwoot.com/hc/user-guide/articles/1677587234-how-to-send-additional-user-information-to-chatwoot-using-sdk"}
    ]},
    {"id": "vendor:yellow-ai", "vendor": "Yellow.ai", "agent": "Yellow AI chatbot", "proves": "widget", "aiSource": "https://docs.yellow.ai/docs/platform_concepts/channelConfiguration/chat-widget-faq", "rules": [
      {"id": "yellow-ai/req/cdn.yellowmessenger.com", "kind": "request", "match": "host", "host": "cdn.yellowmessenger.com", "source": "https://docs.yellow.ai/docs/platform_concepts/channelConfiguration/web-widget"},
      {"id": "yellow-ai/req/cloud.yellow.ai", "kind": "request", "match": "host", "host": "cloud.yellow.ai", "source": "https://docs.yellow.ai/docs/platform_concepts/channelConfiguration/web-widget"},
      {"id": "yellow-ai/mark/window.YellowMessenger", "kind": "marker", "match": "global", "value": "YellowMessenger", "source": "https://docs.yellow.ai/docs/platform_concepts/channelConfiguration/web-widget"},
      {"id": "yellow-ai/mark/script[src*=\"cdn.yellowmessenger.com/plugin/widget-v2\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"cdn.yellowmessenger.com/plugin/widget-v2\"]", "source": "https://docs.yellow.ai/docs/platform_concepts/channelConfiguration/web-widget"}
    ]},
    {"id": "vendor:haptik", "vendor": "Haptik", "agent": "Haptik conversational AI agent", "proves": "widget", "aiSource": "https://www.haptik.ai/", "rules": [
      {"id": "haptik/req/toolassets.haptikapi.com", "kind": "request", "match": "host", "host": "toolassets.haptikapi.com", "source": "https://docs.haptik.ai/web-sdk/how-to-deploy-a-bot-on-my-website"},
      {"id": "haptik/mark/script[src*=\"toolassets.haptikapi.com/platform/javascript-xdk\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"toolassets.haptikapi.com/platform/javascript-xdk\"]", "source": "https://docs.haptik.ai/web-sdk/how-to-deploy-a-bot-on-my-website"}
    ]},
    {"id": "vendor:kore-ai", "vendor": "Kore.ai", "agent": "Kore.ai bots / AI agents", "proves": "widget", "aiSource": "https://kore.ai/", "rules": [
      {"id": "kore-ai/req/bots.kore.ai", "kind": "request", "match": "host", "host": "bots.kore.ai", "source": "https://raw.githubusercontent.com/Koredotcom/web-kore-sdk/master/README.md"},
      {"id": "kore-ai/mark/window.koreBotChat", "kind": "marker", "match": "global", "value": "koreBotChat", "source": "https://raw.githubusercontent.com/Koredotcom/web-kore-sdk/master/README.md"}
    ]},
    {"id": "vendor:front", "vendor": "Front", "agent": "Front Autopilot / AI agents", "proves": "widget", "aiSource": "https://front.com/", "rules": [
      {"id": "front/req/chat-assets.frontapp.com", "kind": "request", "match": "host", "host": "chat-assets.frontapp.com", "source": "https://help.front.com/en/articles/2529"},
      {"id": "front/mark/window.FrontChat", "kind": "marker", "match": "global", "value": "FrontChat", "source": "https://help.front.com/en/articles/2529"},
      {"id": "front/mark/script[src*=\"chat-assets.frontapp.com/v1/chat.bundle.js\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"chat-assets.frontapp.com/v1/chat.bundle.js\"]", "source": "https://help.front.com/en/articles/2529"}
    ]},
    {"id": "vendor:olark", "vendor": "Olark", "agent": "Olark AI agent", "proves": "widget", "aiSource": "https://www.olark.com/", "rules": [
      {"id": "olark/mark/window.olark", "kind": "marker", "match": "global", "value": "olark", "source": "https://www.olark.com/api"}
    ]},
    {"id": "vendor:qualified", "vendor": "Qualified", "agent": "Qualified AI SDR agent (Piper)", "proves": "widget", "aiSource": "https://university.qualified.com/setting-up-qualified-75/javascript-setup-167", "rules": [
      {"id": "qualified/req/*.qualified.com", "kind": "request", "match": "host-suffix", "host": "qualified.com", "source": "https://university.qualified.com/setting-up-qualified-75/javascript-setup-167"},
      {"id": "qualified/mark/window.qualified", "kind": "marker", "match": "global", "value": "qualified", "source": "https://university.qualified.com/setting-up-qualified-75/javascript-setup-167"}
    ]},
    {"id": "vendor:ibm", "vendor": "IBM", "agent": "watsonx Assistant", "proves": "widget", "aiSource": "https://cloud.ibm.com/docs/watson-assistant?topic=watson-assistant-about&format=markdown", "rules": [
      {"id": "ibm/req/web-chat.global.assistant.watson.appdomain.cloud", "kind": "request", "match": "host", "host": "web-chat.global.assistant.watson.appdomain.cloud", "source": "https://cloud.ibm.com/docs/watson-assistant?topic=watson-assistant-web-chat-architecture&format=markdown"}    ]},
    {"id": "vendor:zoho-salesiq", "vendor": "Zoho SalesIQ", "agent": "Zoho SalesIQ AI chatbot", "proves": "widget", "aiSource": "https://www.zoho.com/salesiq/chatbot.html", "rules": [
      {"id": "zoho-salesiq/req/salesiq.zohopublic.com", "kind": "request", "match": "host", "host": "salesiq.zohopublic.com", "source": "https://help.zoho.com/portal/en/kb/salesiq-2-0/for-administrators/setup-brand/articles/personalize-your-salesiq-chat-window-with-new-custom-widgets"},
      {"id": "zoho-salesiq/mark/script#zsiqscript", "kind": "marker", "match": "selector", "value": "script#zsiqscript", "source": "https://help.zoho.com/portal/en/kb/salesiq-2-0/for-administrators/setup-brand/articles/personalize-your-salesiq-chat-window-with-new-custom-widgets"}
    ]},
    {"id": "vendor:tawk-to", "vendor": "tawk.to", "agent": "AI Assist", "proves": "widget", "aiSource": "https://help.tawk.to/category/ai-assist", "rules": [
      {"id": "tawk-to/req/embed.tawk.to", "kind": "request", "match": "host", "host": "embed.tawk.to", "source": "https://raw.githubusercontent.com/tawk/tawk-messenger-react/main/src/utils/widget.js"},
      {"id": "tawk-to/mark/script[src*=\"embed.tawk.to/\"]", "kind": "marker", "match": "selector", "value": "script[src*=\"embed.tawk.to/\"]", "source": "https://raw.githubusercontent.com/tawk/tawk-messenger-react/main/src/utils/widget.js"}
    ]}
  ]
};
