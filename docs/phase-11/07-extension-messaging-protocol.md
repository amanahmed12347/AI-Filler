# Extension messaging protocol

The exact extension popup URL may send one type key with GET_CONNECTION_STATUS, GET_TAB_STATE, TEST_CONTENT_CONNECTION or OPEN_WORKSPACE. Replies are `{ok,data}` or `{ok,error}`. Only the worker may send PING_FIXTURE to the injected script. [Chrome messaging](https://developer.chrome.com/docs/extensions/develop/concepts/messaging)
