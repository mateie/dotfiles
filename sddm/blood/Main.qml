import QtQuick
import QtQuick.Controls.Basic

Rectangle {
    id: root
    width: 1920
    height: 1080
    color: "#0a0a0a"

    readonly property color red: "#b3001b"
    readonly property color redHi: "#e0112b"
    readonly property color text: "#e6e6e6"
    readonly property color muted: "#8a8a8a"
    readonly property string uiFont: "Rubik"

    property int sessionIndex: sessionModel.lastIndex
    property string userName: userModel.lastUser !== ""
        ? userModel.lastUser
        : userModel.data(userModel.index(0, 0), Qt.UserRole + 1)

    // Wallpaper, darkened
    Image {
        anchors.fill: parent
        source: config.background
        fillMode: Image.PreserveAspectCrop
        asynchronous: true
        visible: status === Image.Ready
    }
    Rectangle {
        anchors.fill: parent
        color: "#000000"
        opacity: 0.6
    }

    Column {
        anchors.centerIn: parent
        anchors.verticalCenterOffset: -40
        spacing: 6

        Text {
            id: clock
            anchors.horizontalCenter: parent.horizontalCenter
            text: Qt.formatTime(new Date(), "HH:mm")
            color: root.redHi
            font.family: root.uiFont
            font.pixelSize: 110
            font.bold: true
        }

        Text {
            id: dateText
            anchors.horizontalCenter: parent.horizontalCenter
            text: Qt.formatDate(new Date(), "dddd, d MMMM")
            color: root.muted
            font.family: root.uiFont
            font.pixelSize: 20
        }

        Item { width: 1; height: 36 }

        Text {
            anchors.horizontalCenter: parent.horizontalCenter
            text: root.userName
            color: root.text
            font.family: root.uiFont
            font.pixelSize: 17
            font.weight: Font.Medium
        }

        Item { width: 1; height: 4 }

        TextField {
            id: password
            anchors.horizontalCenter: parent.horizontalCenter
            width: 320
            height: 50
            focus: true
            echoMode: TextInput.Password
            placeholderText: "Password"
            placeholderTextColor: root.muted
            color: root.text
            font.family: root.uiFont
            font.pixelSize: 16
            horizontalAlignment: TextInput.AlignHCenter
            selectByMouse: true

            background: Rectangle {
                color: "#d90a0a0a"
                border.width: 2
                border.color: password.activeFocus ? root.redHi : root.red
            }

            onAccepted: {
                errorText.text = ""
                sddm.login(root.userName, password.text, root.sessionIndex)
            }
        }

        Text {
            id: errorText
            anchors.horizontalCenter: parent.horizontalCenter
            text: ""
            color: root.redHi
            font.family: root.uiFont
            font.pixelSize: 13
        }
    }

    // Bottom-right power actions
    Row {
        anchors.right: parent.right
        anchors.bottom: parent.bottom
        anchors.margins: 32
        spacing: 24

        Repeater {
            model: [
                { label: "Reboot",    action: function() { sddm.reboot() } },
                { label: "Shut Down", action: function() { sddm.powerOff() } }
            ]

            Text {
                text: modelData.label
                color: area.containsMouse ? root.redHi : root.muted
                font.family: root.uiFont
                font.pixelSize: 14

                MouseArea {
                    id: area
                    anchors.fill: parent
                    hoverEnabled: true
                    cursorShape: Qt.PointingHandCursor
                    onClicked: modelData.action()
                }
            }
        }
    }

    Timer {
        interval: 1000
        running: true
        repeat: true
        onTriggered: {
            clock.text = Qt.formatTime(new Date(), "HH:mm")
            dateText.text = Qt.formatDate(new Date(), "dddd, d MMMM")
        }
    }

    Connections {
        target: sddm
        function onLoginFailed() {
            errorText.text = "Wrong Password"
            password.text = ""
            password.forceActiveFocus()
        }
    }

    Component.onCompleted: password.forceActiveFocus()
}