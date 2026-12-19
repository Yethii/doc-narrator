"""Generate the share-sheet workflow locally. Signing is a separate, explicit step."""
import plistlib
from pathlib import Path
from uuid import uuid4

workflow = {
    "WFWorkflowName": "Send to Doc Narrator",
    "WFWorkflowMinimumClientVersion": 900,
    "WFWorkflowMinimumClientVersionString": "900",
    "WFWorkflowClientVersion": "4018.0.4",
    "WFWorkflowIcon": {"WFWorkflowIconStartColor": 2071128575, "WFWorkflowIconGlyphNumber": 59726},
    "WFWorkflowTypes": ["ActionExtension"],
    "WFWorkflowHasShortcutInputVariables": True,
    "WFWorkflowInputContentItemClasses": [
        "WFGenericFileContentItem", "WFPDFContentItem", "WFImageContentItem",
        "WFMediaContentItem", "WFStringContentItem", "WFRichTextContentItem",
        "WFURLContentItem", "WFSafariWebPageContentItem", "WFContactContentItem",
        "WFLocationContentItem", "WFArticleContentItem",
    ],
    "WFWorkflowOutputContentItemClasses": [],
    "WFWorkflowImportQuestions": [],
    "WFWorkflowActions": [],
}


def action(identifier, output, source=None, **params):
    uid = str(uuid4()).upper()
    if source:
        params["WFInput"] = {"WFSerializationType": "WFTextTokenAttachment", "Value": source}
    workflow["WFWorkflowActions"].append({
        "WFWorkflowActionIdentifier": "is.workflow.actions." + identifier,
        "WFWorkflowActionParameters": dict(params, UUID=uid),
    })
    return {"Type": "ActionOutput", "OutputUUID": uid, "OutputName": output}


archive = action("makezip", "Archive", {"Type": "ExtensionInput"}, WFArchiveFormat="zip")
encoded = action("base64encode", "Base64 Encoded", archive,
                 WFEncodeMode="Encode", WFBase64LineBreakMode="None")
action("setclipboard", "Clipboard", encoded, WFLocalOnly=True)
action("notification", "", WFNotificationActionTitle="Doc Narrator",
       WFNotificationActionBody="Open Doc Narrator and tap Paste shared file to save your copy.",
       WFNotificationActionSound=False)
out = Path(".private/Send to Doc Narrator.shortcut")
out.parent.mkdir(exist_ok=True)
out.write_bytes(plistlib.dumps(workflow, fmt=plistlib.FMT_BINARY))
